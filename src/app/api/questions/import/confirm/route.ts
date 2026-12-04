import { requireMinRole, success, badRequest, logAction, getClientIP } from '@/lib/api-utils';
import prisma from '@/lib/prisma';
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const user = await requireMinRole(request, 'teacher');
    if (user instanceof NextResponse) return user;

    const { batchId, autoApprove } = await request.json();
    if (!batchId) return badRequest('Thiếu mã lô nhập.');

    const batch = await prisma.questionImportBatch.findUnique({ where: { id: batchId } });
    if (!batch) return badRequest('Không tìm thấy lô nhập.');
    if (batch.status !== 'pending') return badRequest('Lô nhập đã được xử lý.');

    const rows = await prisma.questionImportRowLog.findMany({
      where: { batchId, status: 'pending' },
      orderBy: { rowNumber: 'asc' },
    });

    const canApprove = ['super_admin', 'admin', 'exam_officer'].includes(user.role);
    const targetStatus = (canApprove && autoApprove) ? 'approved' : 'draft';
    const now = new Date();

    const createPayloads = [];
    const validRowIds: string[] = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (!row.data) continue;
      const data = JSON.parse(row.data);
      const timestamp = Date.now().toString(36).toUpperCase();
      const rand = Math.random().toString(36).substring(2, 5).toUpperCase();
      const questionCode = (data.questionCode && String(data.questionCode).trim()) || `CEA-${timestamp}${rand}${i}`;

      createPayloads.push({
        questionCode,
        contentDomain: data.contentDomain || null,
        sourceReference: data.sourceReference || null,
        bloomLevel: data.bloomLevel || null,
        contextText: data.contextText || null,
        questionText: data.questionText,
        optionA: data.optionA,
        optionB: data.optionB,
        optionC: data.optionC,
        optionD: data.optionD,
        correctOption: data.correctOption || 'A',
        explanation: data.explanation || null,
        status: targetStatus as 'draft' | 'approved',
        reviewerId: targetStatus === 'approved' ? user.id : null,
        approvedAt: targetStatus === 'approved' ? now : null,
        createdById: user.id,
      });
      validRowIds.push(row.id);
    }

    // Batch insert in chunks of 200 for fast serverless execution (supports 1,500+ questions effortlessly)
    let imported = 0;
    const CHUNK = 200;
    for (let i = 0; i < createPayloads.length; i += CHUNK) {
      const slice = createPayloads.slice(i, i + CHUNK);
      const res = await prisma.question.createMany({
        data: slice,
        skipDuplicates: true,
      });
      imported += res.count;
    }

    const errors = createPayloads.length - imported;

    if (validRowIds.length > 0) {
      await prisma.questionImportRowLog.updateMany({
        where: { id: { in: validRowIds } },
        data: { status: 'success' },
      });
    }

    await prisma.questionImportBatch.update({
      where: { id: batchId },
      data: { status: 'confirmed', importedCount: imported, errorCount: batch.errorCount + errors, confirmedAt: now },
    });

    await logAction({
      userId: user.id,
      action: 'IMPORT',
      module: 'QUESTION',
      details: { batchId, imported, errors, status: targetStatus },
      ipAddress: getClientIP(request),
    });
    return success({ imported, errors, batchId, status: targetStatus });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Lỗi hệ thống.' }, { status: 500 });
  }
}
