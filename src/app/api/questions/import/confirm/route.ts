import { requireMinRole, success, badRequest, logAction, getClientIP } from '@/lib/api-utils';
import prisma from '@/lib/prisma';
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const user = await requireMinRole(request, 'teacher');
    if (user instanceof NextResponse) return user;

    const { batchId } = await request.json();
    if (!batchId) return badRequest('Thiếu mã lô nhập.');

    const batch = await prisma.questionImportBatch.findUnique({ where: { id: batchId } });
    if (!batch) return badRequest('Không tìm thấy lô nhập.');
    if (batch.status !== 'pending') return badRequest('Lô nhập đã được xử lý.');

    const rows = await prisma.questionImportRowLog.findMany({
      where: { batchId, status: 'pending' },
      orderBy: { rowNumber: 'asc' },
    });

    let imported = 0;
    let errors = 0;

    for (const row of rows) {
      if (!row.data) continue;
      const data = JSON.parse(row.data);

      try {
        const timestamp = Date.now().toString(36).toUpperCase();
        const rand = Math.random().toString(36).substring(2, 5).toUpperCase();
        const questionCode = (data.questionCode && String(data.questionCode).trim()) || `CEA-${timestamp}${rand}`;

        await prisma.question.create({
          data: {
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
            status: 'draft',
            createdById: user.id,
          },
        });

        await prisma.questionImportRowLog.update({
          where: { id: row.id }, data: { status: 'success' },
        });
        imported++;
      } catch (e) {
        await prisma.questionImportRowLog.update({
          where: { id: row.id }, data: { status: 'error', error: (e as Error).message },
        });
        errors++;
      }
    }

    await prisma.questionImportBatch.update({
      where: { id: batchId },
      data: { status: 'confirmed', importedCount: imported, errorCount: errors, confirmedAt: new Date() },
    });

    await logAction({ userId: user.id, action: 'IMPORT', module: 'QUESTION', details: { batchId, imported, errors }, ipAddress: getClientIP(request) });
    return success({ imported, errors, batchId });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Lỗi hệ thống.' }, { status: 500 });
  }
}
