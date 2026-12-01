import { requireMinRole, success, badRequest, forbidden, notFound, logAction, getClientIP } from '@/lib/api-utils';
import prisma from '@/lib/prisma';
import { NextResponse } from 'next/server';
import { normalizeBloomLevel } from '@/lib/constants';

const questionInclude = {
  subject: true, domain: true, topic: true, gradeLevel: true, cognitiveLevel: true, difficultyLevel: true,
  createdBy: { select: { id: true, fullName: true, email: true } },
  reviewedBy: { select: { id: true, fullName: true, email: true } },
  questionTags: { include: { tag: true } },
  reviewLogs: { orderBy: { changedAt: 'desc' as const } },
};

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireMinRole(request, 'teacher');
    if (user instanceof NextResponse) return user;
    const { id } = await params;

    const q = await prisma.question.findUnique({ where: { id }, include: questionInclude });
    if (!q) return notFound('Không tìm thấy câu hỏi.');

    if (user.role === 'teacher') {
      const assigned = await prisma.teacherSubject.findMany({ where: { userId: user.id } });
      const isCreator = q.createdById === user.id;
      const isInSubject = q.subjectId && assigned.some(a => a.subjectId === q.subjectId);
      if (!isCreator && !isInSubject) return forbidden('Không có quyền xem câu hỏi này.');
    }

    return success(q);
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Lỗi hệ thống.' }, { status: 500 });
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireMinRole(request, 'teacher');
    if (user instanceof NextResponse) return user;
    const { id } = await params;

    const existing = await prisma.question.findUnique({ where: { id } });
    if (!existing) return notFound('Không tìm thấy câu hỏi.');

    if (user.role === 'teacher') {
      if (existing.createdById !== user.id) return forbidden('Không có quyền.');
      if (!['draft', 'rejected'].includes(existing.status)) {
        return badRequest('Chỉ có thể sửa câu hỏi ở trạng thái nháp hoặc bị từ chối.');
      }
    }

    const body = await request.json();
    const { tagIds, ...rest } = body;

    // Prevent changing answer key / options if question is already part of a finalized exam
    const isChangingKeyOrOptions =
      (rest.correctOption !== undefined && rest.correctOption !== existing.correctOption) ||
      (rest.optionA !== undefined && rest.optionA !== existing.optionA) ||
      (rest.optionB !== undefined && rest.optionB !== existing.optionB) ||
      (rest.optionC !== undefined && rest.optionC !== existing.optionC) ||
      (rest.optionD !== undefined && rest.optionD !== existing.optionD);

    if (isChangingKeyOrOptions) {
      const inFinalizedExam = await prisma.examQuestion.count({
        where: { questionId: id, exam: { status: 'finalized' } },
      });
      if (inFinalizedExam > 0) {
        return badRequest('Câu hỏi này đã nằm trong đề thi đã chốt nên không thể thay đổi phương án A/B/C/D hoặc đáp án đúng. Hãy tạo câu hỏi mới nếu cần phiên bản khác.');
      }
    }

    // Validate questionCode if changed
    if (rest.questionCode !== undefined) {
      const trimmedCode = String(rest.questionCode || '').trim();
      if (!trimmedCode) {
        delete rest.questionCode;
      } else if (trimmedCode !== existing.questionCode) {
        const dup = await prisma.question.findUnique({ where: { questionCode: trimmedCode } });
        if (dup) {
          return badRequest(`ID câu hỏi "${trimmedCode}" đã tồn tại. Vui lòng chọn ID khác.`);
        }
        rest.questionCode = trimmedCode;
      } else {
        delete rest.questionCode;
      }
    }

    if (rest.contentDomain !== undefined) {
      rest.contentDomain = rest.contentDomain ? String(rest.contentDomain).trim() : null;
    }
    if (rest.sourceReference !== undefined) {
      rest.sourceReference = rest.sourceReference ? String(rest.sourceReference).trim() : null;
    }
    if (rest.bloomLevel !== undefined) {
      rest.bloomLevel = rest.bloomLevel ? (normalizeBloomLevel(rest.bloomLevel) || String(rest.bloomLevel).trim()) : null;
    }

    if (tagIds !== undefined) {
      await prisma.questionTag.deleteMany({ where: { questionId: id } });
      if (tagIds.length > 0) {
        await prisma.questionTag.createMany({ data: tagIds.map((tid: string) => ({ questionId: id, tagId: tid })) });
      }
    }

    // Remove fields that shouldn't be directly updated
    delete rest.status;
    delete rest.createdById;

    if (rest.estimatedDifficulty) rest.estimatedDifficulty = Number(rest.estimatedDifficulty);

    const question = await prisma.question.update({
      where: { id }, data: rest,
      include: {
        subject: true, domain: true, topic: true, gradeLevel: true, cognitiveLevel: true, difficultyLevel: true,
        createdBy: { select: { id: true, fullName: true } }, questionTags: { include: { tag: true } },
      },
    });

    await prisma.questionReviewLog.create({
      data: { questionId: id, changedById: user.id, oldStatus: existing.status, newStatus: question.status, comment: 'Cập nhật câu hỏi' },
    });

    return success(question);
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Lỗi hệ thống.' }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireMinRole(request, 'teacher');
    if (user instanceof NextResponse) return user;
    const { id } = await params;

    const existing = await prisma.question.findUnique({ where: { id } });
    if (!existing) return notFound('Không tìm thấy câu hỏi.');

    if (user.role === 'teacher' && existing.createdById !== user.id) {
      return forbidden('Bạn không có quyền xóa câu hỏi này.');
    }

    const usedInAttempts = await prisma.examAttemptQuestion.count({ where: { questionId: id } });
    if (usedInAttempts > 0) {
      return badRequest('Không thể xóa câu hỏi đã được sử dụng trong bài thi của thí sinh.');
    }

    // Hard delete: clean up dependent records before removing question
    await prisma.questionTag.deleteMany({ where: { questionId: id } });
    await prisma.questionReviewLog.deleteMany({ where: { questionId: id } });
    await prisma.examAnswer.deleteMany({ where: { questionId: id } });
    await prisma.examAttemptQuestion.deleteMany({ where: { questionId: id } });
    await prisma.examQuestion.deleteMany({ where: { questionId: id } });
    await prisma.question.updateMany({ where: { parentId: id }, data: { parentId: null } });
    await prisma.question.updateMany({ where: { supersededById: id }, data: { supersededById: null } });
    await prisma.question.delete({ where: { id } });

    await logAction({ userId: user.id, action: 'DELETE', module: 'QUESTION', targetId: id, ipAddress: getClientIP(request) });
    return success({ message: 'Đã xóa hoàn toàn câu hỏi.' });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Lỗi hệ thống.' }, { status: 500 });
  }
}
