import { requireAuth, requireMinRole, success, badRequest, notFound, forbidden, logAction, getClientIP } from '@/lib/api-utils';
import prisma from '@/lib/prisma';
import { NextResponse } from 'next/server';
import { drawQuestionsForMatrix } from '@/lib/matrix-draw';

const sessionInclude = {
  exam: {
    select: {
      id: true, name: true, code: true, maxAttempts: true, showResults: true,
      matrix: { select: { items: { select: { requiredCount: true } } } },
      _count: { select: { examQuestions: true } },
    },
  },
  createdBy: { select: { id: true, fullName: true } },
  participants: { include: { student: { select: { id: true, fullName: true, email: true } } } },
  _count: { select: { attempts: true } },
};

/** Generate a short human-readable 6-char join code (uppercase letters + digits, no ambiguous chars) */
function generateAccessCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // exclude 0,O,1,I
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

/** Ensure the generated code is unique in the DB */
async function uniqueAccessCode(): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = generateAccessCode();
    const existing = await prisma.examSession.findUnique({ where: { accessCode: code } });
    if (!existing) return code;
  }
  // Fallback: timestamp-based code
  return `E${Date.now().toString(36).toUpperCase().slice(-5)}`;
}

export async function GET(request: Request) {
  try {
    const user = await requireAuth(request);
    if (user instanceof NextResponse) return user;

    const url = new URL(request.url);
    const myExams = url.searchParams.get('my');

    // Student: get their assigned sessions
    if (user.role === 'student' || myExams === 'true') {
      const assigned = await prisma.examParticipant.findMany({
        where: { studentId: user.id },
        include: {
          session: {
            include: {
              exam: {
                select: {
                  id: true, name: true, code: true,
                  matrix: { select: { items: { select: { requiredCount: true } } } },
                  _count: { select: { examQuestions: true } },
                },
              },
            },
          },
        },
      });

      const results = await Promise.all(assigned.map(async (ss) => {
        const attempt = await prisma.examAttempt.findUnique({
          where: { sessionId_studentId: { sessionId: ss.sessionId, studentId: user.id } },
        });
        return { ...ss.session, attempt };
      }));

      return success(results);
    }

    // Admin/teacher view
    const where: Record<string, unknown> = {};
    if (user.role === 'teacher') where.createdById = user.id;

    const sessions = await prisma.examSession.findMany({ where, include: sessionInclude, orderBy: { createdAt: 'desc' } });
    return success(sessions);
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Lỗi hệ thống.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireMinRole(request, 'exam_officer');
    if (user instanceof NextResponse) return user;

    const { examId, name, startTime, endTime, durationMinutes, studentIds, allowSelfJoin, examMode, fixedQuestionIds } = await request.json();
    if (!examId || !name) return badRequest('Thiếu thông tin bắt buộc.');

    const mode = examMode === 'fixed_for_analysis' ? 'fixed_for_analysis' : 'random_per_student';

    const exam = await prisma.exam.findUnique({
      where: { id: examId },
      include: {
        matrix: { include: { items: { include: { difficultyLevel: true } } } },
        examQuestions: { include: { question: true }, orderBy: { displayOrder: 'asc' } },
      },
    });
    if (!exam) return notFound('Không tìm thấy đề thi.');
    if (exam.status !== 'finalized') return badRequest('Chỉ có thể tạo phiên thi từ đề thi đã chốt.');

    let resolvedFixedIds: string[] | null = null;
    if (mode === 'fixed_for_analysis') {
      const validPoolIds = new Set(exam.examQuestions.map(eq => eq.questionId));
      if (Array.isArray(fixedQuestionIds) && fixedQuestionIds.length > 0) {
        const cleaned = Array.from(new Set(fixedQuestionIds.filter((id: unknown): id is string => typeof id === 'string' && validPoolIds.has(id))));
        if (cleaned.length === 0) {
          return badRequest('Danh sách câu hỏi cố định không hợp lệ.');
        }
        resolvedFixedIds = cleaned;
      } else if (exam.matrix && exam.matrix.items.length > 0) {
        // Draw ONE fixed set obeying the matrix so all students in this session take the exact same exam
        const draw = drawQuestionsForMatrix(
          exam.matrix,
          exam.examQuestions.map(eq => ({
            questionId: eq.questionId,
            blueprintItemId: eq.blueprintItemId,
            question: eq.question,
          }))
        );
        if (!draw.ok) return badRequest(draw.error);
        resolvedFixedIds = draw.selected.map(s => s.questionId);
      } else {
        resolvedFixedIds = exam.examQuestions.map(eq => eq.questionId);
      }
    }

    // Always generate an access code so students can always join via code
    const accessCode = await uniqueAccessCode();

    const session = await prisma.examSession.create({
      data: {
        examId, name,
        startTime: startTime ? new Date(startTime) : null,
        endTime: endTime ? new Date(endTime) : null,
        durationMinutes: Number(durationMinutes) || 60,
        status: 'scheduled',
        accessCode,
        allowSelfJoin: allowSelfJoin === true,
        examMode: mode,
        fixedQuestionIds: resolvedFixedIds ? JSON.stringify(resolvedFixedIds) : null,
        createdById: user.id,
        participants: studentIds?.length ? {
          create: studentIds.map((sid: string) => ({ studentId: sid })),
        } : undefined,
      },
      include: sessionInclude,
    });

    await logAction({ userId: user.id, action: 'CREATE', module: 'SESSION', targetId: session.id, ipAddress: getClientIP(request) });
    return success(session, 201);
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Lỗi hệ thống.' }, { status: 500 });
  }
}
