export const LEARNINGCARE_EMAIL_DOMAIN = 'learningcare.ivsacademy.edu.vn';

export function normalizeCode(raw: string): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function normalizeStudentCode(raw: string): string {
  return normalizeCode(raw);
}

export function normalizeTenantCode(raw: string): string {
  return normalizeCode(raw);
}

export function generateLearningCareStudentLoginCode(studentCode: string): string {
  const loginCode = String(studentCode ?? '').trim();
  if (!loginCode) {
    throw new Error('studentCode is required');
  }
  return loginCode;
}

export function generateLearningCareStudentEmail(input: {
  tenantCode?: string;
  tenantId?: string;
  studentCode: string;
}): string {
  const tenantSegment = normalizeTenantCode(input.tenantCode || input.tenantId || '');
  const studentSegment = normalizeStudentCode(input.studentCode);

  if (!tenantSegment) {
    throw new Error('tenantCode or tenantId is required');
  }
  if (!studentSegment) {
    throw new Error('studentCode is required');
  }

  return `student.${tenantSegment}.${studentSegment}@${LEARNINGCARE_EMAIL_DOMAIN}`;
}
