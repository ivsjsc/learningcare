/**
 * CenterCare by IVS – Copyright © 2026 IVS JSC
 * File: scheduled-attendance.js
 * Module: Attendance / Scheduled
 * Version: v2.1.0
 *
 * Scheduled auto-attendance job.
 *
 * Policy
 *   - Runs every 30 minutes (asia-southeast1).
 *   - For every center (users/{uid}), finds `sessions` whose `end_time` is in
 *     the last 12h and are not yet cancelled.
 *   - For each enrolled student without an attendance record, writes an
 *     `absent` record with `auto_marked: true`.
 *   - Updates per-student `used_sessions` stats following the new policy:
 *     present + late + absent = 1 used session; excused is exempt.
 *   - Writes a summary to `users/{uid}/auto_attendance_runs` for audit.
 *
 * Also exposes a manual callable `runAutoAttendanceNow` that processes only
 * the caller's own data (used by the "Điểm danh tự động" button in the UI
 * when teachers want to trigger the same logic server-side).
 */

const { onSchedule } = require('firebase-functions/v2/scheduler');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');

const REGION = 'asia-southeast1';
const LOOKBACK_HOURS = 12;

function toDate(value) {
  if (!value) return null;
  if (value?.toDate) return value.toDate();
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

async function processSessionsForUser(db, uid, windowStart, windowEnd, source = 'scheduled') {
  const sessionsSnap = await db
    .collection('users').doc(uid)
    .collection('sessions')
    .get();

  const endedSessions = [];
  sessionsSnap.forEach((doc) => {
    const data = doc.data() || {};
    const end = toDate(data.end_time);
    if (!end) return;
    if (end >= windowStart && end <= windowEnd && data.status !== 'cancelled') {
      endedSessions.push({ id: doc.id, ...data });
    }
  });

  if (endedSessions.length === 0) {
    return { sessionsProcessed: 0, markedCount: 0, affectedStudentIds: [] };
  }

  // Preload students, classes (they rarely change; fetching once is cheaper
  // than per-session queries for a small/medium center).
  const [studentsSnap, classesSnap] = await Promise.all([
    db.collection('users').doc(uid).collection('students').get(),
    db.collection('users').doc(uid).collection('classes').get(),
  ]);
  const students = studentsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const classes = classesSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  let sessionsProcessed = 0;
  let markedCount = 0;
  const affectedStudents = new Set();

  for (const session of endedSessions) {
    // Find existing attendance docs for this session.
    const attSnap = await db
      .collection('users').doc(uid)
      .collection('attendance')
      .where('session_id', '==', String(session.id))
      .get();
    const markedIds = new Set(attSnap.docs.map((d) => (d.data() || {}).student_id));

    const enrolled = students.filter((s) => {
      // Mirror the client-side filter in src/Attendance.tsx so the scheduled
      // run does not write absent records for students whose enrollment is
      // paused (bảo lưu) or no longer active.
      if (s.is_frozen) return false;
      if (s.status && s.status !== 'active') return false;
      const ids = Array.isArray(s.class_ids)
        ? s.class_ids
        : (s.class_id ? [s.class_id] : []);
      return ids.includes(session.class_id);
    });
    const unmarked = enrolled.filter((s) => !markedIds.has(s.id));
    if (unmarked.length === 0) continue;

    sessionsProcessed++;
    const iso = new Date().toISOString();
    const sessionDate = session.date
      || (toDate(session.start_time) || new Date()).toISOString().slice(0, 10);

    // Use per-document `create()` (instead of a merge-set batch) so that if a
    // teacher marks a student as present/late between the read above and this
    // write, the create rejects with ALREADY_EXISTS and we simply skip —
    // preventing silent overwrite of human-entered attendance (TOCTOU race).
    // We parallelise with Promise.allSettled in chunks to stay well clear of
    // the 500-op batch limit and to keep write latency bounded.
    const CHUNK = 200;
    for (let offset = 0; offset < unmarked.length; offset += CHUNK) {
      const chunk = unmarked.slice(offset, offset + CHUNK);
      const results = await Promise.allSettled(chunk.map((s) => {
        const attId = `${session.id}_${s.id}`;
        const ref = db
          .collection('users').doc(uid)
          .collection('attendance').doc(attId);
        return ref.create({
          id: attId,
          student_id: s.id,
          student_name: s.name || '',
          session_id: String(session.id),
          class_id: String(session.class_id || ''),
          class_name: String(session.class_name || ''),
          status: 'absent',
          checked_at: iso,
          date: sessionDate,
          auto_marked: true,
          auto_marked_by: 'scheduled_function',
        }).then(() => s.id);
      }));
      results.forEach((r, idx) => {
        if (r.status === 'fulfilled') {
          affectedStudents.add(chunk[idx].id);
          markedCount++;
        } else {
          // ALREADY_EXISTS just means a teacher (or earlier run) already
          // recorded attendance for this student — that's the expected
          // no-op and must NOT overwrite the existing status.
          const code = r.reason?.code;
          if (code !== 6 /* ALREADY_EXISTS (gRPC) */
              && code !== 'already-exists'
              && !/already exists/i.test(String(r.reason?.message || ''))) {
            console.error('[auto-attendance] failed to create record', {
              uid, session_id: session.id, student_id: chunk[idx].id,
              reason: r.reason?.message || String(r.reason),
            });
          }
        }
      });
    }
  }

  // Recompute used_sessions for affected students.
  // Policy: present + late + absent all count; excused is exempt.
  for (const sid of affectedStudents) {
    try {
      const attQ = await db
        .collection('users').doc(uid)
        .collection('attendance')
        .where('student_id', '==', sid)
        .get();
      const records = attQ.docs.map((d) => d.data() || {});
      const used = records.filter((r) =>
        r.status === 'present' || r.status === 'late' || r.status === 'absent'
      ).length;

      const studentRef = db.collection('users').doc(uid)
        .collection('students').doc(sid);
      const studentDoc = await studentRef.get();
      if (!studentDoc.exists) continue;
      const student = studentDoc.data() || {};

      const hasClass = student.class_id
        || (Array.isArray(student.class_ids) && student.class_ids.length > 0);
      if (student.is_frozen || !hasClass) continue;

      const totalSessions = Number(student.total_sessions) || 0;
      const remaining = Math.max(0, totalSessions - used);

      // Re-derive sessions_per_week from the student's primary class.
      const primaryClassId = student.class_id
        || (Array.isArray(student.class_ids) ? student.class_ids[0] : '');
      const cls = classes.find((c) => c.id === primaryClassId);
      let sessionsPerWeek = 3;
      try {
        // schedule_detail is stored by the client as a JSON string (see
        // src/pages/ClassDetail.tsx — `JSON.stringify(currentSlots)`), so
        // parse it before inspection. Fall back to the legacy `schedule_details`
        // field if present for backwards compatibility.
        const rawSchedule = cls?.schedule_detail
          ? (typeof cls.schedule_detail === 'string'
              ? JSON.parse(cls.schedule_detail)
              : cls.schedule_detail)
          : (cls?.schedule_details
              ? (typeof cls.schedule_details === 'string'
                  ? JSON.parse(cls.schedule_details)
                  : cls.schedule_details)
              : []);
        const slots = Array.isArray(rawSchedule) ? rawSchedule : [];
        const count = slots.reduce(
          (sum, slot) => sum + (Array.isArray(slot.weekdays) ? slot.weekdays.length : 0),
          0
        );
        if (count > 0) sessionsPerWeek = count;
      } catch (_e) { /* keep default */ }

      let estimatedRenewalDate = student.estimated_renewal_date || '';
      if (sessionsPerWeek > 0 && remaining > 0) {
        const daysRemaining = Math.ceil((remaining / sessionsPerWeek) * 7);
        const d = new Date();
        d.setDate(d.getDate() + daysRemaining);
        estimatedRenewalDate = d.toISOString().slice(0, 10);
      }

      await studentRef.update({
        used_sessions: used,
        estimated_renewal_date: estimatedRenewalDate,
      });
    } catch (err) {
      console.warn('[scheduled-attendance] recompute failed for student', sid, err?.message);
    }
  }

  // Audit log.
  if (sessionsProcessed > 0) {
    await db
      .collection('users').doc(uid)
      .collection('auto_attendance_runs')
      .add({
        run_at: FieldValue.serverTimestamp(),
        source,
        window_start: windowStart.toISOString(),
        window_end: windowEnd.toISOString(),
        sessions_processed: sessionsProcessed,
        marked_absent: markedCount,
        affected_student_count: affectedStudents.size,
      });
  }

  return {
    sessionsProcessed,
    markedCount,
    affectedStudentIds: Array.from(affectedStudents),
  };
}

exports.autoAttendanceScheduled = onSchedule(
  {
    region: REGION,
    schedule: 'every 30 minutes',
    timeZone: 'Asia/Ho_Chi_Minh',
    memory: '512MiB',
    timeoutSeconds: 540,
  },
  async () => {
    const db = getFirestore();
    const now = new Date();
    const windowStart = new Date(now.getTime() - LOOKBACK_HOURS * 60 * 60 * 1000);

    // Iterate over every center (user doc).
    const usersSnap = await db.collection('users').get();
    let totalSessions = 0;
    let totalMarked = 0;
    for (const userDoc of usersSnap.docs) {
      try {
        const res = await processSessionsForUser(
          db,
          userDoc.id,
          windowStart,
          now,
          'scheduled'
        );
        totalSessions += res.sessionsProcessed;
        totalMarked += res.markedCount;
      } catch (err) {
        console.error(
          '[scheduled-attendance] user failed',
          userDoc.id,
          err?.message
        );
      }
    }
    console.log(
      `[scheduled-attendance] centers=${usersSnap.size} sessions=${totalSessions} marked=${totalMarked}`
    );
  }
);

exports.runAutoAttendanceNow = onCall(
  {
    region: REGION,
    memory: '512MiB',
    timeoutSeconds: 300,
    cors: ['https://ivscentercare.web.app', 'https://ivscentercare.firebaseapp.com'],
  },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Sign-in required.');
    }
    const db = getFirestore();
    const uid = request.auth.uid;
    const now = new Date();
    const lookbackHours = Math.min(
      72,
      Math.max(1, Number(request.data?.lookbackHours) || LOOKBACK_HOURS)
    );
    const windowStart = new Date(now.getTime() - lookbackHours * 60 * 60 * 1000);
    return processSessionsForUser(db, uid, windowStart, now, 'manual');
  }
);
