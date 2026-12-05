import { requireAuth, success, badRequest, forbidden, logAction, getClientIP } from '@/lib/api-utils';
import prisma from '@/lib/prisma';
import { NextResponse } from 'next/server';
import { normalizeBloomLevel } from '@/lib/constants';

const questionInclude = {
  subject: true, domain: true, topic: true, gradeLevel: true, cognitiveLevel: true, difficultyLevel: true,
  createdBy: { select: { id: true, fullName: true, email: true } },
  reviewedBy: { select: { id: true, fullName: true, email: true } },
  questionTags: { include: { tag: true } },
};

export async function GET(request: Request) {
  try {
    const user = await requireAuth(request);
    if (user instanceof NextResponse) return user;

    if (user.role === 'student') return forbidden('Không có quyền truy cập.');

    const url = new URL(request.url);
    const search = url.searchParams.get('search')?.trim();
    const contentDomain = url.searchParams.get('contentDomain')?.trim();
    const sourceReference = url.searchParams.get('sourceReference')?.trim();
    const bloomLevel = url.searchParams.get('bloomLevel')?.trim();
    const subjectId = url.searchParams.get('subjectId');
    const domainId = url.searchParams.get('domainId');
    const topicId = url.searchParams.get('topicId');
    const gradeLevelId = url.searchParams.get('gradeLevelId');
    const cognitiveLevelId = url.searchParams.get('cognitiveLevelId');
    const status = url.searchParams.get('status');
    const createdById = url.searchParams.get('createdById');
    const page = parseInt(url.searchParams.get('page') || '1');
    const pageSize = parseInt(url.searchParams.get('pageSize') || '20');

    const baseWhere: Record<string, unknown> = {};

    // Teacher restrictions
    if (user.role === 'teacher') {
      baseWhere.createdById = user.id;
      const assigned = await prisma.teacherSubject.findMany({ where: { userId: user.id } });
      if (assigned.length > 0) {
        baseWhere.subjectId = { in: assigned.map(a => a.subjectId) };
      }
    }

    const where: Record<string, unknown> = { ...baseWhere };

    if (search) {
      where.OR = [
        { questionCode: { contains: search, mode: 'insensitive' } },
        { contentDomain: { contains: search, mode: 'insensitive' } },
        { sourceReference: { contains: search, mode: 'insensitive' } },
        { contextText: { contains: search, mode: 'insensitive' } },
        { questionText: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (contentDomain) where.contentDomain = contentDomain;
    if (sourceReference) where.sourceReference = sourceReference;
    if (bloomLevel) where.bloomLevel = bloomLevel;
    if (subjectId) where.subjectId = subjectId;
    if (domainId) where.domainId = domainId;
    if (topicId) where.topicId = topicId;
    if (gradeLevelId) where.gradeLevelId = gradeLevelId;
    if (cognitiveLevelId) where.cognitiveLevelId = cognitiveLevelId;
    if (status) where.status = status;
    if (createdById) where.createdById = createdById;

    const skip = (page - 1) * pageSize;
    const [total, questions, domainFacets, refFacets] = await Promise.all([
      prisma.question.count({ where }),
      prisma.question.findMany({
        where, include: questionInclude,
        orderBy: { createdAt: 'desc' }, skip, take: pageSize,
      }),
      prisma.question.findMany({
        where: { ...baseWhere, contentDomain: { not: null } },
        distinct: ['contentDomain'],
        select: { contentDomain: true },
        orderBy: { contentDomain: 'asc' },
      }),
      prisma.question.findMany({
        where: { ...baseWhere, sourceReference: { not: null } },
        distinct: ['sourceReference'],
        select: { sourceReference: true },
        orderBy: { sourceReference: 'asc' },
      }),
    ]);

    // Attach lightweight cumulative empirical stats (assignedCount, answeredCount, pValue) for the current page
    const pageIds = questions.map((q) => q.id);
    const statsByQ = new Map<string, { assignedCount: number; answeredCount: number; correctCount: number }>();
    if (pageIds.length > 0) {
      const aqs = await prisma.examAttemptQuestion.findMany({
        where: {
          questionId: { in: pageIds },
          attempt: { status: { in: ['submitted', 'auto_submitted', 'expired'] } },
        },
        select: {
          questionId: true,
          answers: { select: { originalOption: true, isCorrect: true }, take: 1 },
        },
      });
      for (const aq of aqs) {
        const cur = statsByQ.get(aq.questionId) || { assignedCount: 0, answeredCount: 0, correctCount: 0 };
        cur.assignedCount += 1;
        const ans = aq.answers[0];
        if (ans?.originalOption && ['A', 'B', 'C', 'D'].includes(ans.originalOption)) {
          cur.answeredCount += 1;
          if (ans.isCorrect) cur.correctCount += 1;
        }
        statsByQ.set(aq.questionId, cur);
      }
    }

    const enrichedQuestions = questions.map((q) => {
      const st = statsByQ.get(q.id);
      const pValue = st && st.answeredCount > 0 ? Number((st.correctCount / st.answeredCount).toFixed(4)) : null;
      return {
        ...q,
        itemStats: st ? { ...st, blankCount: Math.max(0, st.assignedCount - st.answeredCount), pValue } : null,
      };
    });

    return success({
      total,
      page,
      pageSize,
      data: enrichedQuestions,
      facets: {
        contentDomains: domainFacets.map(f => f.contentDomain).filter((v): v is string => Boolean(v && v.trim())),
        sourceReferences: refFacets.map(f => f.sourceReference).filter((v): v is string => Boolean(v && v.trim())),
      },
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Lỗi hệ thống.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAuth(request);
    if (user instanceof NextResponse) return user;

    if (!['super_admin', 'admin', 'teacher', 'exam_officer'].includes(user.role)) {
      return forbidden('Không có quyền tạo câu hỏi.');
    }

    const body = await request.json();
    const {
      questionCode: rawCode,
      contentDomain,
      sourceReference,
      bloomLevel: rawBloom,
      questionText,
      optionA,
      optionB,
      optionC,
      optionD,
      correctOption: rawCorrect,
      subjectId,
      domainId,
      topicId,
      gradeLevelId,
      cognitiveLevelId,
      difficultyLevelId,
      estimatedDifficulty,
      contextText,
      explanation,
      questionImage,
      status: reqStatus,
      tagIds,
    } = body;

    const correctOption = (rawCorrect ? String(rawCorrect).trim().toUpperCase() : 'A');

    if (!questionText || !optionA || !optionB || !optionC || !optionD) {
      return badRequest('Thiếu các trường bắt buộc (Nội dung câu hỏi và 4 đáp án A, B, C, D).');
    }
    if (!['A', 'B', 'C', 'D'].includes(correctOption)) {
      return badRequest('Đáp án đúng phải là A, B, C hoặc D.');
    }

    // Teacher subject check
    if (user.role === 'teacher' && subjectId) {
      const assigned = await prisma.teacherSubject.findUnique({
        where: { userId_subjectId: { userId: user.id, subjectId } },
      });
      if (!assigned) return forbidden('Bạn chỉ có thể tạo câu hỏi trong môn học được phân công.');
    }

    let questionCode = rawCode ? String(rawCode).trim() : '';
    if (questionCode) {
      const exists = await prisma.question.findUnique({ where: { questionCode } });
      if (exists) {
        return badRequest(`ID câu hỏi "${questionCode}" đã tồn tại. Vui lòng chọn ID khác.`);
      }
    } else {
      const timestamp = Date.now().toString(36).toUpperCase();
      const rand = Math.random().toString(36).substring(2, 5).toUpperCase();
      questionCode = `CEA-${timestamp}${rand}`;
    }

    const bloomLevel = normalizeBloomLevel(rawBloom) || (rawBloom ? String(rawBloom).trim() : null);

    const newStatus = (['super_admin', 'admin', 'exam_officer'].includes(user.role) && reqStatus)
      ? reqStatus : 'draft';

    const question = await prisma.question.create({
      data: {
        questionCode,
        contentDomain: contentDomain ? String(contentDomain).trim() : null,
        sourceReference: sourceReference ? String(sourceReference).trim() : null,
        bloomLevel,
        questionText,
        optionA,
        optionB,
        optionC,
        optionD,
        correctOption,
        subjectId: subjectId || null,
        domainId: domainId || null,
        topicId: topicId || null,
        gradeLevelId: gradeLevelId || null,
        cognitiveLevelId: cognitiveLevelId || null,
        difficultyLevelId: difficultyLevelId || null,
        estimatedDifficulty: estimatedDifficulty ? Number(estimatedDifficulty) : 0.5,
        contextText: contextText ? String(contextText) : null,
        explanation: explanation ? String(explanation) : null,
        questionImage: questionImage || null,
        status: newStatus as 'draft' | 'pending_review' | 'approved' | 'rejected' | 'archived',
        createdById: user.id,
        questionTags: tagIds?.length ? { create: tagIds.map((id: string) => ({ tagId: id })) } : undefined,
      },
      include: questionInclude,
    });

    await prisma.questionReviewLog.create({
      data: { questionId: question.id, changedById: user.id, oldStatus: null, newStatus, comment: 'Tạo câu hỏi mới' },
    });

    await logAction({ userId: user.id, action: 'CREATE', module: 'QUESTION', targetId: question.id, ipAddress: getClientIP(request) });
    return success(question, 201);
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Lỗi hệ thống.' }, { status: 500 });
  }
}
