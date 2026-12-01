// ─── Organization Metadata ─────────────────────────────────────────

export const ORG_INFO = {
  appName: 'QBank VNU-CEA',
  unitName: 'Trung tâm Kiểm định chất lượng Giáo dục - Đại học Quốc gia Hà Nội',
  unitShort: 'VNU-CEA',
  director: 'PGS. TS Tạ Thị Thu Hiền',
  author: 'Hữu Tài Genz',
} as const;

// ─── Bloom Taxonomy (6 Levels) ─────────────────────────────────────

export const BLOOM_LEVELS = [
  { code: 'B1', level: 1, name: 'Nhớ', label: 'Mức 1: Nhớ', color: '#475569', bg: '#f1f5f9' },
  { code: 'B2', level: 2, name: 'Hiểu', label: 'Mức 2: Hiểu', color: '#0369a1', bg: '#e0f2fe' },
  { code: 'B3', level: 3, name: 'Vận dụng', label: 'Mức 3: Vận dụng', color: '#15803d', bg: '#dcfce7' },
  { code: 'B4', level: 4, name: 'Phân tích', label: 'Mức 4: Phân tích', color: '#a16207', bg: '#fef9c3' },
  { code: 'B5', level: 5, name: 'Đánh giá', label: 'Mức 5: Đánh giá', color: '#c2410c', bg: '#ffedd5' },
  { code: 'B6', level: 6, name: 'Sáng tạo', label: 'Mức 6: Sáng tạo', color: '#047857', bg: '#d1fae5' },
] as const;

export type BloomCode = (typeof BLOOM_LEVELS)[number]['code'];

export const BLOOM_LEVEL_MAP: Record<string, (typeof BLOOM_LEVELS)[number]> = Object.fromEntries(
  BLOOM_LEVELS.map((b) => [b.code, b])
);

export function getBloomLabel(code?: string | null): string {
  if (!code) return '—';
  return BLOOM_LEVEL_MAP[code]?.label || code;
}

export function normalizeBloomLevel(input?: string | null): BloomCode | null {
  if (!input) return null;
  const raw = String(input).trim();
  if (!raw) return null;
  const upper = raw.toUpperCase();

  // Direct code B1..B6 or number 1..6
  if (upper === 'B1' || upper === '1' || upper === 'MỨC 1' || upper === 'MUC 1') return 'B1';
  if (upper === 'B2' || upper === '2' || upper === 'MỨC 2' || upper === 'MUC 2') return 'B2';
  if (upper === 'B3' || upper === '3' || upper === 'MỨC 3' || upper === 'MUC 3') return 'B3';
  if (upper === 'B4' || upper === '4' || upper === 'MỨC 4' || upper === 'MUC 4') return 'B4';
  if (upper === 'B5' || upper === '5' || upper === 'MỨC 5' || upper === 'MUC 5') return 'B5';
  if (upper === 'B6' || upper === '6' || upper === 'MỨC 6' || upper === 'MUC 6') return 'B6';

  const lower = raw.toLowerCase();
  if (lower.includes('sáng tạo') || lower.includes('sang tao') || lower.includes('creat')) return 'B6';
  if (lower.includes('đánh giá') || lower.includes('danh gia') || lower.includes('evaluat')) return 'B5';
  if (lower.includes('phân tích') || lower.includes('phan tich') || lower.includes('analy')) return 'B4';
  if (lower.includes('vận dụng') || lower.includes('van dung') || lower.includes('apply') || upper === 'VD' || upper === 'VDC') return 'B3';
  if (lower.includes('hiểu') || lower.includes('hieu') || lower.includes('understand') || upper === 'TH') return 'B2';
  if (lower.includes('nhớ') || lower.includes('nho') || lower.includes('nhận biết') || lower.includes('remember') || upper === 'NB') return 'B1';

  return null;
}

// ─── Role Labels (Vietnamese) ──────────────────────────────────────

export const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Quản trị hệ thống',
  admin: 'Quản trị viên',
  exam_officer: 'Khảo thí',
  teacher: 'Giảng viên / Biên soạn',
  student: 'Thí sinh',
};

export const ROLE_COLORS: Record<string, string> = {
  super_admin: '#dc2626',
  admin: '#15803d',
  exam_officer: '#d97706',
  teacher: '#0d9488',
  student: '#0284c7',
};

// ─── Status Labels (Vietnamese) ────────────────────────────────────

export const QUESTION_STATUS_LABELS: Record<string, string> = {
  draft: 'Nháp',
  pending_review: 'Chờ duyệt',
  approved: 'Đã duyệt',
  rejected: 'Từ chối',
  archived: 'Lưu trữ',
};

export const QUESTION_STATUS_COLORS: Record<string, string> = {
  draft: 'default',
  pending_review: 'orange',
  approved: 'green',
  rejected: 'red',
  archived: 'cyan',
};

export const EXAM_STATUS_LABELS: Record<string, string> = {
  draft: 'Nháp',
  published: 'Đã xuất bản',
  finalized: 'Đã chốt',
  archived: 'Lưu trữ',
};

export const SESSION_STATUS_LABELS: Record<string, string> = {
  scheduled: 'Chưa bắt đầu',
  active: 'Đang diễn ra',
  ended: 'Đã kết thúc',
};

export const SESSION_STATUS_COLORS: Record<string, string> = {
  scheduled: 'blue',
  active: 'green',
  ended: 'default',
};

// ─── Role Hierarchy ────────────────────────────────────────────────

const ROLE_HIERARCHY: Record<string, number> = {
  super_admin: 5,
  admin: 4,
  exam_officer: 3,
  teacher: 2,
  student: 1,
};

export function hasMinRole(userRole: string, minRole: string): boolean {
  return (ROLE_HIERARCHY[userRole] || 0) >= (ROLE_HIERARCHY[minRole] || 99);
}

export function hasRole(userRole: string, allowedRoles: string[]): boolean {
  return allowedRoles.includes(userRole);
}

// ─── Permission Helpers ────────────────────────────────────────────

export function canManageUsers(role: string): boolean {
  return hasRole(role, ['super_admin', 'admin']);
}

export function canManageQuestions(role: string): boolean {
  return hasRole(role, ['super_admin', 'admin', 'exam_officer', 'teacher']);
}

export function canReviewQuestions(role: string): boolean {
  return hasRole(role, ['super_admin', 'admin', 'exam_officer']);
}

export function canManageExams(role: string): boolean {
  return hasRole(role, ['super_admin', 'admin', 'exam_officer']);
}

export function canImportQuestions(role: string): boolean {
  return hasRole(role, ['super_admin', 'admin']);
}

export function canExportResults(role: string): boolean {
  return hasRole(role, ['super_admin', 'admin', 'exam_officer']);
}

export function canManageSettings(role: string): boolean {
  return hasRole(role, ['super_admin', 'admin']);
}

export const CORRECT_OPTIONS = ['A', 'B', 'C', 'D'] as const;
