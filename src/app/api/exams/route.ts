import { requireMinRole, success, badRequest, logAction, getClientIP } from '@/lib/api-utils';
import prisma from '@/lib/prisma';
import { NextResponse } from 'next/server';
import { drawQuestionsForMatrix, PoolEntry } from '@/lib/matrix-draw';

const examInclude = {
  matrix: { include: { items: true } },
  createdBy: { select: { id: true, fullName: true } },
  examQuestions: {
    include: { question: { include: { subject: true, domain: true, topic: true, cognitiveLevel: true } } },
    orderBy: { displayOrder: 'asc' as const },
  },
  _count: { select: { sessions: true, examQuestions: true } },
};

export async function GET(request: Request) {
  try {
    const user = await requireMinRole(request, 'teacher');
    if (user instanceof NextResponse) return user;

    const url = new URL(request.url);
    const status = url.searchParams.get('status');
    const where: Record<string, unknown> = {};
    if (status) where.status = status;
    if (user.role === 'teacher') where.createdById = user.id;

    const exams = await prisma.exam.findMany({
      where,
      include: {
        matrix: {
          include: {
            items: { select: { id: true, requiredCount: true } },
          },
        },
        createdBy: { select: { id: true, fullName: true } },
        _count: { select: { examQuestions: true, sessions: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return success(exams);
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Lỗi hệ thống.' }, { status: 500 });
  }
}

// Create exam from matrix with selected question pool (strictly validated against matrix structure)
export async function POST(request: Request) {
  try {
    const user = await requireMinRole(request, 'exam_officer');
    if (user instanceof NextResponse) return user;

    const { name, matrixId, numberOfVariants = 1, questionIds, poolByItem } = await request.json();
    if (!name || !matrixId) return badRequest('Tên đề thi và ma trận là bắt buộc.');

    const matrix = await prisma.examMatrix.findUnique({
      where: { id: matrixId },
      include: { items: { include: { difficultyLevel: true } } },
    });
    if (!matrix) return badRequest('Không tìm thấy ma trận.');
    if (!matrix.items || matrix.items.length === 0) {
      return badRequest('Ma trận chưa có ô cấu trúc câu hỏi nào.');
    }

    const totalRequired = matrix.items.reduce((sum, it) => sum + (Number(it.requiredCount) || 0), 0);
    if (totalRequired <= 0) {
      return badRequest('Tổng số câu yêu cầu của ma trận phải lớn hơn 0.');
    }

    // Build item-to-questionId mapping if client sent poolByItem
    const qToItemMap = new Map<string, string>();
    const allRequestedIds = new Set<string>();
    if (Array.isArray(poolByItem)) {
      for (const entry of poolByItem as { blueprintItemId?: string; questionIds?: string[] }[]) {
        if (!entry?.blueprintItemId || !Array.isArray(entry.questionIds)) continue;
        for (const qid of entry.questionIds) {
          if (!qToItemMap.has(qid)) qToItemMap.set(qid, entry.blueprintItemId);
          allRequestedIds.add(qid);
        }
      }
    }
    if (Array.isArray(questionIds)) {
      for (const qid of questionIds as string[]) {
        allRequestedIds.add(qid);
      }
    }

    let poolEntries: PoolEntry[] = [];

    if (allRequestedIds.size > 0) {
      // === USER-SELECTED SOURCE POOL ===
      const qs = await prisma.question.findMany({
        where: { id: { in: Array.from(allRequestedIds) }, status: 'approved' },
      });
      if (qs.length === 0) {
        return badRequest('Không có câu hỏi hợp lệ nào được chọn. Câu hỏi phải ở trạng thái Đã duyệt.');
      }
      const qMap = new Map(qs.map((q) => [q.id, q]));
      for (const qid of allRequestedIds) {
        const q = qMap.get(qid);
        if (!q) continue;
        poolEntries.push({
          questionId: q.id,
          blueprintItemId: qToItemMap.get(q.id) || null,
          question: q,
        });
      }
    } else {
      // === AUTO POOL: load all approved questions matching each matrix item ===
      const seen = new Set<string>();
      for (const item of matrix.items) {
        const where: Record<string, unknown> = { status: 'approved' };
        if (matrix.subjectId) where.subjectId = matrix.subjectId;
        if (item.contentDomain) where.contentDomain = item.contentDomain;
        if (item.sourceReference) where.sourceReference = item.sourceReference;
        if (item.bloomLevel) where.bloomLevel = item.bloomLevel;
        if (item.domainId) where.domainId = item.domainId;
        if (item.topicId) where.topicId = item.topicId;
        if (item.cognitiveLevelId) where.cognitiveLevelId = item.cognitiveLevelId;
        if (item.difficultyLevelId) {
          where.difficultyLevelId = item.difficultyLevelId;
        } else if (item.difficultyLevel) {
          where.estimatedDifficulty = { gte: item.difficultyLevel.minVal, lte: item.difficultyLevel.maxVal };
        }
        const available = await prisma.question.findMany({ where });
        for (const q of available) {
          if (!seen.has(q.id)) {
            seen.add(q.id);
            poolEntries.push({ questionId: q.id, blueprintItemId: item.id, question: q });
          }
        }
      }
    }

    // STRICT MATRIX VALIDATION: verify the source pool CAN draw exactly `totalRequired`
    // non-duplicate questions satisfying every single matrix cell!
    const validation = drawQuestionsForMatrix(matrix, poolEntries);
    if (!validation.ok) {
      return badRequest(validation.error);
    }

    const count = await prisma.exam.count();
    const createdExams = [];

    for (let variant = 1; variant <= Math.min(numberOfVariants, 10); variant++) {
      let examCode = `DE-${String(count + variant).padStart(4, '0')}-${Date.now().toString().slice(-6)}`;
      if (numberOfVariants > 1) examCode += `-V${variant}`;

      const exam = await prisma.exam.create({
        data: {
          name: numberOfVariants > 1 ? `${name} (Mã ${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[(variant - 1) % 26]})` : name,
          code: examCode.substring(0, 50),
          matrixId,
          status: 'draft',
          createdById: user.id,
          examQuestions: {
            create: poolEntries.map((entry, idx) => {
              const opts = ['A', 'B', 'C', 'D'].sort(() => Math.random() - 0.5);
              return {
                questionId: entry.questionId,
                blueprintItemId: entry.blueprintItemId || null,
                displayOrder: idx + 1,
                optionMap: JSON.stringify({ A: opts[0], B: opts[1], C: opts[2], D: opts[3] }),
              };
            }),
          },
        },
        include: examInclude,
      });

      createdExams.push(exam);
    }

    await logAction({
      userId: user.id,
      action: 'GENERATE_EXAM',
      module: 'EXAM',
      targetId: createdExams[0]?.id,
      details: {
        matrixId,
        matrixQuestionCount: totalRequired,
        sourcePoolSize: poolEntries.length,
        variants: numberOfVariants,
      },
      ipAddress: getClientIP(request),
    });

    const result = numberOfVariants > 1 ? createdExams : createdExams[0];
    return success({ exam: result, warnings: [], matrixQuestionCount: totalRequired, sourcePoolSize: poolEntries.length }, 201);
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Lỗi hệ thống.' }, { status: 500 });
  }
}
