import { requireMinRole, success, badRequest, logAction, getClientIP } from '@/lib/api-utils';
import prisma from '@/lib/prisma';
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const user = await requireMinRole(request, 'exam_officer');
    if (user instanceof NextResponse) return user;

    const body = await request.json().catch(() => ({}));
    const { ids, statuses } = body as { ids?: string[]; statuses?: string[] };

    const where: Record<string, unknown> = {};
    if (Array.isArray(ids) && ids.length > 0) {
      where.id = { in: ids };
    } else {
      const targetStatuses = Array.isArray(statuses) && statuses.length > 0
        ? statuses
        : ['draft', 'pending_review'];
      where.status = { in: targetStatuses };
    }

    const res = await prisma.question.updateMany({
      where,
      data: {
        status: 'approved',
        reviewerId: user.id,
        approvedAt: new Date(),
      },
    });

    await logAction({
      userId: user.id,
      action: 'BULK_APPROVE',
      module: 'QUESTION',
      details: { count: res.count },
      ipAddress: getClientIP(request),
    });

    return success({ approvedCount: res.count });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Lỗi hệ thống.' }, { status: 500 });
  }
}
