/**
 * LearningCare Account Utilities (CommonJS)
 */

const LEARNINGCARE_EMAIL_DOMAIN = 'learningcare.ivsacademy.edu.vn';

function normalizeCode(raw) {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeStudentCode(raw) {
  return normalizeCode(raw);
}

function normalizeTenantCode(raw) {
  return normalizeCode(raw);
}

function generateLearningCareStudentLoginCode(studentCode) {
  const loginCode = String(studentCode ?? '').trim();
  if (!loginCode) {
    throw new Error('studentCode is required');
  }
  return loginCode;
}

function generateLearningCareStudentEmail(input) {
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

function parseLearningCareStudentEmail(email) {
  const normalized = String(email ?? '').trim().toLowerCase();
  const domainSuffix = `@${LEARNINGCARE_EMAIL_DOMAIN}`;
  
  if (!normalized.endsWith(domainSuffix)) {
    return null;
  }
  
  const localPart = normalized.slice(0, -domainSuffix.length);
  
  if (!localPart.startsWith('student.')) {
    return null;
  }
  
  const segments = localPart.slice('student.'.length).split('.');
  
  if (segments.length < 2) {
    return null;
  }
  
  const studentCode = segments[segments.length - 1];
  const tenantCode = segments.slice(0, -1).join('.');
  
  return {
    tenantCode,
    studentCode,
    email: normalized,
  };
}

module.exports = {
  LEARNINGCARE_EMAIL_DOMAIN,
  normalizeCode,
  normalizeStudentCode,
  normalizeTenantCode,
  generateLearningCareStudentLoginCode,
  generateLearningCareStudentEmail,
  parseLearningCareStudentEmail,
};
