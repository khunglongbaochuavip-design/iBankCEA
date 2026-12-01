import { requireMinRole } from '@/lib/api-utils';
import { NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import prisma from '@/lib/prisma';
import { QUESTION_STATUS_LABELS, getBloomLabel } from '@/lib/constants';

export async function GET(request: Request) {
  try {
    const user = await requireMinRole(request, 'teacher');
    if (user instanceof NextResponse) return user;

    const url = new URL(request.url);
    const search = url.searchParams.get('search')?.trim();
    const contentDomain = url.searchParams.get('contentDomain')?.trim();
    const sourceReference = url.searchParams.get('sourceReference')?.trim();
    const bloomLevel = url.searchParams.get('bloomLevel')?.trim();
    const status = url.searchParams.get('status')?.trim();
    const subjectId = url.searchParams.get('subjectId')?.trim();

    const where: Record<string, unknown> = {};
    if (contentDomain) where.contentDomain = contentDomain;
    if (sourceReference) where.sourceReference = sourceReference;
    if (bloomLevel) where.bloomLevel = bloomLevel;
    if (status) where.status = status;
    if (subjectId) where.subjectId = subjectId;

    if (user.role === 'teacher') {
      where.createdById = user.id;
    }

    if (search) {
      where.OR = [
        { questionCode: { contains: search, mode: 'insensitive' } },
        { contentDomain: { contains: search, mode: 'insensitive' } },
        { sourceReference: { contains: search, mode: 'insensitive' } },
        { contextText: { contains: search, mode: 'insensitive' } },
        { questionText: { contains: search, mode: 'insensitive' } },
      ];
    }

    const questions = await prisma.question.findMany({
      where,
      include: {
        domain: true,
        cognitiveLevel: true,
        createdBy: { select: { fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Ngan_Hang_Cau_Hoi');

    ws.columns = [
      { header: 'ID câu hỏi', key: 'code', width: 18 },
      { header: 'Nội dung / Lĩnh vực', key: 'contentDomain', width: 28 },
      { header: 'Số Văn bản căn cứ', key: 'sourceReference', width: 24 },
      { header: 'Bloom (6 mức độ)', key: 'bloom', width: 20 },
      { header: 'Ngữ cảnh câu hỏi', key: 'contextText', width: 36 },
      { header: 'Nội dung câu hỏi', key: 'questionText', width: 48 },
      { header: 'Đáp án A (Mặc định đúng)', key: 'a', width: 28 },
      { header: 'Đáp án B', key: 'b', width: 28 },
      { header: 'Đáp án C', key: 'c', width: 28 },
      { header: 'Đáp án D', key: 'd', width: 28 },
      { header: 'Đáp án đúng', key: 'correct', width: 14 },
      { header: 'Giải thích', key: 'explanation', width: 36 },
      { header: 'Trạng thái', key: 'status', width: 14 },
      { header: 'Người tạo', key: 'creator', width: 20 },
      { header: 'Ngày tạo', key: 'createdAt', width: 20 },
    ];

    ws.getRow(1).height = 28;
    ws.getRow(1).eachCell(cell => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF15803D' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    });

    const cleanText = (txt?: string | null) =>
      txt ? txt.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim() : '';

    questions.forEach(q => {
      const domainLabel = q.contentDomain || q.domain?.name || '';
      const bloomLabel = q.bloomLevel ? getBloomLabel(q.bloomLevel) : (q.cognitiveLevel?.name || '');

      const row = ws.addRow({
        code: q.questionCode,
        contentDomain: domainLabel,
        sourceReference: q.sourceReference || '',
        bloom: bloomLabel,
        contextText: cleanText(q.contextText),
        questionText: cleanText(q.questionText),
        a: cleanText(q.optionA),
        b: cleanText(q.optionB),
        c: cleanText(q.optionC),
        d: cleanText(q.optionD),
        correct: q.correctOption || 'A',
        explanation: cleanText(q.explanation),
        status: QUESTION_STATUS_LABELS[q.status] || q.status,
        creator: q.createdBy?.fullName || '—',
        createdAt: q.createdAt ? new Date(q.createdAt).toLocaleString('vi-VN') : '',
      });
      row.alignment = { vertical: 'top', wrapText: true };
    });

    const buffer = await wb.xlsx.writeBuffer();
    return new NextResponse(buffer, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename=qbank_vnu_cea_export.xlsx',
      },
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Lỗi hệ thống.' }, { status: 500 });
  }
}
