import { prisma } from '../src/lib/prisma';
import bcrypt from 'bcryptjs';

async function main() {
  console.log('Khởi tạo dữ liệu hệ thống mặc định (Clean Edition)...');
  const defaultPassword = await bcrypt.hash('password123', 10);

  const users = [
    { email: 'superadmin@qbank.local', fullName: 'Super Admin', role: 'super_admin' as const },
    { email: 'admin@qbank.local', fullName: 'Quản trị viên', role: 'admin' as const },
    { email: 'khaothi@qbank.local', fullName: 'Cán bộ Khảo thí', role: 'exam_officer' as const },
  ];

  for (const u of users) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: { ...u, passwordHash: defaultPassword },
    });
  }

  const cogLevels = [
    { code: 'B1', name: 'Nhớ', description: 'Mức 1 — Ghi nhớ, nhận diện kiến thức, khái niệm, quy định', sortOrder: 1 },
    { code: 'B2', name: 'Hiểu', description: 'Mức 2 — Giải thích, diễn giải, tóm tắt, phân loại thông tin', sortOrder: 2 },
    { code: 'B3', name: 'Vận dụng', description: 'Mức 3 — Áp dụng kiến thức, quy định vào tình huống cụ thể', sortOrder: 3 },
    { code: 'B4', name: 'Phân tích', description: 'Mức 4 — Phân tách cấu trúc, đối chiếu, xác định mối quan hệ', sortOrder: 4 },
    { code: 'B5', name: 'Đánh giá', description: 'Mức 5 — Nhận định, thẩm định, phán xét dựa trên tiêu chuẩn', sortOrder: 5 },
    { code: 'B6', name: 'Sáng tạo', description: 'Mức 6 — Đề xuất giải pháp, thiết kế, xây dựng phương án mới', sortOrder: 6 },
  ];
  for (const c of cogLevels) {
    await prisma.cognitiveLevel.upsert({ where: { code: c.code }, update: { name: c.name, description: c.description, sortOrder: c.sortOrder }, create: c });
  }

  const diffLevels = [
    { code: 'EASY', name: 'Dễ (0.0 - 0.4)', minVal: 0, maxVal: 0.4 },
    { code: 'MEDIUM', name: 'Vừa (0.4 - 0.7)', minVal: 0.4, maxVal: 0.7 },
    { code: 'HARD', name: 'Khó (0.7 - 1.0)', minVal: 0.7, maxVal: 1.0 },
  ];
  for (const d of diffLevels) {
    await prisma.difficultyLevel.upsert({ where: { code: d.code }, update: {}, create: d });
  }

  await prisma.systemSetting.upsert({
    where: { key: 'app_name' }, update: {}, create: { key: 'app_name', value: 'QBank' }
  });

  console.log('Hoàn tất khởi tạo hệ thống sạch!');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
