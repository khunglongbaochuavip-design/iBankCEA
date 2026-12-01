import { requireMinRole } from '@/lib/api-utils';
import { NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import { BLOOM_LEVELS } from '@/lib/constants';

export async function GET(request: Request) {
  try {
    const user = await requireMinRole(request, 'teacher');
    if (user instanceof NextResponse) return user;

    const wb = new ExcelJS.Workbook();

    // Sheet 1: Standardized Import Template
    const ws = wb.addWorksheet('Nhap_Cau_Hoi');

    ws.columns = [
      { header: 'ID câu hỏi (tùy chọn)', key: 'code', width: 20 },
      { header: 'Nội dung / Lĩnh vực', key: 'contentDomain', width: 28 },
      { header: 'Số Văn bản căn cứ', key: 'sourceReference', width: 24 },
      { header: 'Bloom (B1-B6)', key: 'bloom', width: 20 },
      { header: 'Ngữ cảnh câu hỏi', key: 'contextText', width: 34 },
      { header: 'Nội dung câu hỏi *', key: 'questionText', width: 48 },
      { header: 'Đáp án A (Mặc định đúng) *', key: 'a', width: 30 },
      { header: 'Đáp án B *', key: 'b', width: 30 },
      { header: 'Đáp án C *', key: 'c', width: 30 },
      { header: 'Đáp án D *', key: 'd', width: 30 },
      { header: 'Đáp án đúng (Mặc định A)', key: 'correct', width: 20 },
      { header: 'Giải thích', key: 'explanation', width: 34 },
    ];

    ws.getRow(1).height = 30;
    ws.getRow(1).eachCell(cell => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF15803D' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    });

    // Example row (Đáp án A là đáp án đúng mặc định)
    const sampleRow = ws.addRow({
      code: 'CEA-KDCL-001',
      contentDomain: 'Kiểm định chất lượng CTĐT',
      sourceReference: 'Thông tư 04/2025/TT-BGDĐT',
      bloom: 'B2',
      contextText: 'Theo quy định hiện hành về quy trình kiểm định chất lượng chương trình đào tạo đại học:',
      questionText: 'Chu kỳ kiểm định chất lượng chương trình đào tạo được quy định là bao nhiêu năm?',
      a: '5 năm',
      b: '3 năm',
      c: '4 năm',
      d: '7 năm',
      correct: 'A',
      explanation: 'Theo quy định hiện hành, giấy chứng nhận kiểm định chất lượng có giá trị trong thời hạn 5 năm.',
    });
    sampleRow.alignment = { vertical: 'top', wrapText: true };

    // Sheet 2: Instructions & 6 Bloom Levels
    const guideWs = wb.addWorksheet('Huong_Dan_Nhap_Lieu');
    guideWs.columns = [
      { header: 'Nhóm thông tin', key: 'group', width: 24 },
      { header: 'Mã / Giá trị hợp lệ', key: 'code', width: 22 },
      { header: 'Tên hiển thị', key: 'name', width: 28 },
      { header: 'Ghi chú sử dụng', key: 'note', width: 48 },
    ];

    guideWs.getRow(1).height = 28;
    guideWs.getRow(1).eachCell(cell => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF22A06B' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
    });

    BLOOM_LEVELS.forEach((b) => {
      guideWs.addRow({
        group: 'Thang Bloom (6 mức độ)',
        code: `${b.code} hoặc ${b.level}`,
        name: b.label,
        note: `Có thể nhập "${b.code}", "${b.level}", hoặc "${b.name}"`,
      });
    });

    guideWs.addRow({
      group: 'ID câu hỏi',
      code: 'Tùy chọn',
      name: 'Mã định danh duy nhất',
      note: 'Để trống hệ thống sẽ tự sinh mã CEA-...; nếu nhập thì không được trùng lặp.',
    });
    guideWs.addRow({
      group: 'Đáp án A',
      code: 'Bắt buộc',
      name: 'Mặc định là Đáp án đúng',
      note: 'Cột "Đáp án đúng" có thể để trống — hệ thống luôn mặc định chọn A là đáp án đúng.',
    });

    const buffer = await wb.xlsx.writeBuffer();
    return new NextResponse(buffer, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename=qbank_vnu_cea_template.xlsx',
      },
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Lỗi hệ thống.' }, { status: 500 });
  }
}
