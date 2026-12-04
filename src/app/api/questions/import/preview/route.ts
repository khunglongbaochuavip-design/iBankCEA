import { requireMinRole, success, badRequest } from '@/lib/api-utils';
import prisma from '@/lib/prisma';
import { NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import { normalizeBloomLevel } from '@/lib/constants';

function cellToString(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object' && 'richText' in (val as Record<string, unknown>)) {
    const rt = (val as { richText: { text: string }[] }).richText;
    return rt.map(r => r.text).join('').trim();
  }
  if (typeof val === 'object' && 'text' in (val as Record<string, unknown>)) {
    return String((val as { text: string }).text || '').trim();
  }
  return String(val).trim();
}

export async function POST(request: Request) {
  try {
    const user = await requireMinRole(request, 'teacher');
    if (user instanceof NextResponse) return user;

    const formData = await request.formData();
    const file = formData.get('file') as File;
    if (!file) return badRequest('Không có file.');

    const arrayBuffer = await file.arrayBuffer();
    const wb = new ExcelJS.Workbook();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (wb.xlsx as any).load(arrayBuffer);
    const ws = wb.worksheets[0];
    if (!ws) return badRequest('File Excel không hợp lệ.');

    const existingCodes = new Set(
      (await prisma.question.findMany({ select: { questionCode: true } })).map(q => q.questionCode.toUpperCase())
    );
    const seenInFile = new Set<string>();

    const preview: { row: number; valid: boolean; error?: string; data?: Record<string, unknown> }[] = [];
    let validCount = 0;
    let errorCount = 0;

    ws.eachRow((row, rowNumber) => {
      if (rowNumber <= 1) return; // Skip header

      const v = row.values as unknown[];
      const questionCode = cellToString(v[1]);
      const contentDomain = cellToString(v[2]);
      const sourceReference = cellToString(v[3]);
      const bloomRaw = cellToString(v[4]);
      const contextText = cellToString(v[5]);
      const questionText = cellToString(v[6]);
      const optionA = cellToString(v[7]);
      const optionB = cellToString(v[8]);
      const optionC = cellToString(v[9]);
      const optionD = cellToString(v[10]);
      const correctRaw = cellToString(v[11]).toUpperCase();
      const explanation = cellToString(v[12]);

      // Skip completely empty rows
      if (!questionCode && !contentDomain && !sourceReference && !questionText && !optionA) {
        return;
      }

      if (!questionText || !optionA || !optionB || !optionC || !optionD) {
        preview.push({ row: rowNumber, valid: false, error: 'Thiếu nội dung câu hỏi hoặc một trong 4 đáp án A, B, C, D.' });
        errorCount++;
        return;
      }

      const correctOption = correctRaw || 'A';
      if (!['A', 'B', 'C', 'D'].includes(correctOption)) {
        preview.push({ row: rowNumber, valid: false, error: `Đáp án đúng không hợp lệ: "${correctOption}". Phải là A, B, C, D hoặc để trống (mặc định A).` });
        errorCount++;
        return;
      }

      if (questionCode) {
        const upperCode = questionCode.toUpperCase();
        if (existingCodes.has(upperCode)) {
          preview.push({ row: rowNumber, valid: false, error: `ID câu hỏi "${questionCode}" đã tồn tại trong hệ thống.` });
          errorCount++;
          return;
        }
        if (seenInFile.has(upperCode)) {
          preview.push({ row: rowNumber, valid: false, error: `ID câu hỏi "${questionCode}" bị trùng lặp trong file Excel.` });
          errorCount++;
          return;
        }
        seenInFile.add(upperCode);
      }

      const bloomLevel = bloomRaw ? normalizeBloomLevel(bloomRaw) : null;
      if (bloomRaw && !bloomLevel) {
        preview.push({ row: rowNumber, valid: false, error: `Mức độ Bloom không hợp lệ: "${bloomRaw}". Hỗ trợ B1–B6, 1–6 hoặc Nhớ/Hiểu/Vận dụng/Phân tích/Đánh giá/Sáng tạo.` });
        errorCount++;
        return;
      }

      validCount++;
      preview.push({
        row: rowNumber,
        valid: true,
        data: {
          questionCode: questionCode || null,
          contentDomain: contentDomain || null,
          sourceReference: sourceReference || null,
          bloomLevel,
          contextText: contextText || null,
          questionText,
          optionA,
          optionB,
          optionC,
          optionD,
          correctOption,
          explanation: explanation || null,
        },
      });
    });

    // Create batch record
    const batch = await prisma.questionImportBatch.create({
      data: {
        fileName: file.name,
        totalRows: preview.length,
        importedCount: 0,
        errorCount,
        status: 'pending',
        importedById: user.id,
      },
    });

    // Store row data for confirmation in bulk (fast even for 1,000+ rows on serverless)
    if (preview.length > 0) {
      await prisma.questionImportRowLog.createMany({
        data: preview.map((item) => ({
          batchId: batch.id,
          rowNumber: item.row,
          status: item.valid ? 'pending' : 'error',
          error: item.error || null,
          data: item.data ? JSON.stringify(item.data) : null,
        })),
      });
    }

    return success({ batchId: batch.id, totalRows: preview.length, validCount, errorCount, preview: preview.slice(0, 100) });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Lỗi hệ thống.' }, { status: 500 });
  }
}
