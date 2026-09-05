/**
 * Shared session entitlement projection for LearningCare.
 * Keep business rules aligned with CenterCare functions/lib/tuitionStats.js.
 *
 * Locked rules:
 * - present / late / absent consume one purchased session.
 * - excused does not consume.
 * - payment/invoice rows do not independently grant sessions.
 * - entitlement_id identifies a purchased package.
 * - legacy rows without entitlement_id are collapsed by class + start_date.
 * - entitlement_sessions_override is an Owner/Admin override.
 */
const CONSUMED_STATUSES = new Set(['present', 'absent', 'late']);

function dedupeLogicalTuitionRecords(records) {
  const list = Array.isArray(records) ? records.filter(Boolean) : [];
  const groups = new Map();
  const passthrough = [];

  for (const rec of list) {
    const invoiceCode = String(rec.invoice_code || '').trim().toUpperCase();
    const studentId = String(rec.student_id || '').trim();
    if (!invoiceCode || !studentId) {
      passthrough.push(rec);
      continue;
    }
    const key = studentId + '::' + invoiceCode;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(rec);
  }

  const canonical = [];
  for (const rows of groups.values()) {
    if (rows.length === 1) {
      canonical.push(rows[0]);
      continue;
    }
    const ranked = [...rows].sort((a, b) => {
      const paidA = Number(a.paid_amount || 0);
      const paidB = Number(b.paid_amount || 0);
      if (paidA !== paidB) return paidB - paidA;

      const statusRank = (value) => {
        const st = String(value || '').toLowerCase();
        if (st === 'paid') return 4;
        if (st === 'partial') return 3;
        if (st === 'overdue') return 2;
        if (st === 'unpaid') return 1;
        return 0;
      };
      const sr = statusRank(b.status) - statusRank(a.status);
      if (sr !== 0) return sr;

      const stamp = (r) => String(
        r.updated_at || r.paid_at || r.created_at || r.registration_date || ''
      );
      return stamp(b).localeCompare(stamp(a));
    });
    canonical.push(ranked[0]);
  }

  return [...canonical, ...passthrough];
}

function computeSessionEntitlementStats(tuitionRecords, attendanceRows) {
  const eligible = (Array.isArray(tuitionRecords) ? tuitionRecords : [])
    .filter(r => Number(r?.sessions_count || 0) > 0 && String(r?.status || '').toLowerCase() !== 'cancelled');

  if (eligible.length === 0) {
    return {
      sessions_count: 0,
      used_sessions: 0,
      attended_sessions: 0,
      absent_sessions: 0,
      excused_sessions: 0,
      remaining_sessions: 0,
      entitlement_count: 0,
      estimated_renewal_date: '',
    };
  }

  const byClass = new Map();
  for (const rec of eligible) {
    const classKey = String(rec.class_id || '__student__');
    if (!byClass.has(classKey)) byClass.set(classKey, []);
    byClass.get(classKey).push(rec);
  }

  let totalSessions = 0;
  let totalUsed = 0;
  let totalAttended = 0;
  let totalAbsent = 0;
  let totalExcused = 0;
  let entitlementCount = 0;
  const renewalCandidates = [];

  for (const [classKey, records] of byClass.entries()) {
    const packages = new Map();
    for (const rec of records) {
      const entitlementId = String(rec.entitlement_id || '').trim();
      const startDate = String(rec.start_date || '').slice(0, 10);
      const packageKey = entitlementId
        ? 'entitlement:' + entitlementId
        : startDate
          ? 'legacy:' + classKey + ':' + startDate
          : 'legacy:' + classKey;

      if (!packages.has(packageKey)) packages.set(packageKey, []);
      packages.get(packageKey).push(rec);
    }

    let classSessions = 0;
    let classStartDate = '';
    let sessionsPerWeek = 0;

    for (const packageRecords of packages.values()) {
      entitlementCount += 1;
      const adjusted = packageRecords
        .filter(r => r.entitlement_sessions_override != null && Number(r.entitlement_sessions_override) >= 0)
        .sort((a, b) => String(b.entitlement_adjusted_at || b.updated_at || b.created_at || '')
          .localeCompare(String(a.entitlement_adjusted_at || a.updated_at || a.created_at || '')))[0];

      const packageSessions = adjusted
        ? Number(adjusted.entitlement_sessions_override)
        : Math.max(...packageRecords.map(r => Number(r.sessions_count || 0)));

      classSessions += Math.max(0, packageSessions);

      for (const r of packageRecords) {
        const d = String(r.start_date || r.registration_date || '').slice(0, 10);
        if (d && (!classStartDate || d < classStartDate)) classStartDate = d;
        sessionsPerWeek = Math.max(sessionsPerWeek, Number(r.sessions_per_week || 0));
      }
    }

    const classAttendance = (Array.isArray(attendanceRows) ? attendanceRows : []).filter(a => {
      const sameClass = classKey === '__student__'
        ? !a?.class_id
        : String(a?.class_id || '') === classKey;
      if (!sameClass) return false;
      const d = String(a?.date || '').slice(0, 10);
      return !classStartDate || !d || d >= classStartDate;
    });

    const used = classAttendance.filter(a => CONSUMED_STATUSES.has(String(a?.status || '').toLowerCase())).length;
    const attended = classAttendance.filter(a => {
      const st = String(a?.status || '').toLowerCase();
      return st === 'present' || st === 'late';
    }).length;
    const absent = classAttendance.filter(a => String(a?.status || '').toLowerCase() === 'absent').length;
    const excused = classAttendance.filter(a => String(a?.status || '').toLowerCase() === 'excused').length;
    const remaining = Math.max(0, classSessions - used);

    totalSessions += classSessions;
    totalUsed += used;
    totalAttended += attended;
    totalAbsent += absent;
    totalExcused += excused;

    if (remaining > 0) {
      const perWeek = Math.max(1, sessionsPerWeek || 2);
      const weeksNeeded = Math.ceil(remaining / perWeek);
      const today = new Date().toISOString().split('T')[0];
      const baseDate = classStartDate && classStartDate > today ? classStartDate : today;
      const d = new Date(baseDate);
      d.setDate(d.getDate() + weeksNeeded * 7);
      renewalCandidates.push(d.toISOString().split('T')[0]);
    }
  }

  return {
    sessions_count: totalSessions,
    used_sessions: totalUsed,
    attended_sessions: totalAttended,
    absent_sessions: totalAbsent,
    excused_sessions: totalExcused,
    remaining_sessions: Math.max(0, totalSessions - totalUsed),
    entitlement_count: entitlementCount,
    estimated_renewal_date: renewalCandidates.sort()[0] || new Date().toISOString().split('T')[0],
  };
}

module.exports = { computeSessionEntitlementStats, dedupeLogicalTuitionRecords };
