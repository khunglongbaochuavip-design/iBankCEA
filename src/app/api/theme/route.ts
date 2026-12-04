import { requireAuth, success } from '@/lib/api-utils';
import prisma from '@/lib/prisma';
import { NextResponse } from 'next/server';

const KEY = 'christmas_theme_enabled';

export async function GET() {
  try {
    const setting = await prisma.systemSetting.findUnique({ where: { key: KEY } });
    // Default ON so Christmas 2026 is visible right away; Admin can toggle OFF anytime
    const christmasEnabled = setting ? setting.value !== 'false' : true;
    return success({ christmasEnabled });
  } catch (err) {
    console.error(err);
    return success({ christmasEnabled: true });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAuth(request);
    if (user instanceof NextResponse) return user;
    if (!['super_admin', 'admin'].includes(user.role)) {
      return NextResponse.json({ error: 'Chỉ quản trị viên mới có quyền bật/tắt giao diện Giáng sinh.' }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const enabled = Boolean(body.christmasEnabled);

    await prisma.systemSetting.upsert({
      where: { key: KEY },
      update: { value: String(enabled), description: 'Bật/tắt hiệu ứng Giáng sinh 2026 toàn hệ thống' },
      create: { key: KEY, value: String(enabled), description: 'Bật/tắt hiệu ứng Giáng sinh 2026 toàn hệ thống' },
    });

    return success({ christmasEnabled: enabled });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Lỗi hệ thống.' }, { status: 500 });
  }
}
