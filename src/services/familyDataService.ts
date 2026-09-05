import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { db } from '../firebase/client';
import type {
  CmsAnnouncement,
  CmsDashboardContent,
  FamilyNotification,
  LinkedStudentSummary,
  ParentStudentLinkRequest,
  StudentBadge,
  StudentGoal,
  StudentRewardPoints,
} from '../types/learningcare';

// ─── Dashboard views (direct Firestore read) ───

export async function getParentStudentViews(parentUserId: string): Promise<LinkedStudentSummary[]> {
  const viewsRef = collection(db, 'familyStudentViews', parentUserId, 'students');
  const snapshot = await getDocs(query(viewsRef, orderBy('studentName'), limit(25)));
  return snapshot.docs.map((item) => item.data() as LinkedStudentSummary);
}

export async function getStudentSelfView(studentUserId: string): Promise<LinkedStudentSummary | null> {
  const viewRef = doc(db, 'studentSelfViews', studentUserId);
  const snapshot = await getDoc(viewRef);
  return snapshot.exists() ? (snapshot.data() as LinkedStudentSummary) : null;
}


// ─── Dashboard CMS content ───

/**
 * Read the single admin-managed dashboard content document.
 *
 * This deliberately uses a direct signed-in Firestore read instead of a Cloud
 * Function. The unified rules allow authenticated LearningCare users to read
 * learningCareCms/dashboard, so one dashboard load costs one document read and
 * does not keep any server instance warm.
 */
export async function getCmsDashboardContent(): Promise<CmsDashboardContent | null> {
  const contentRef = doc(db, 'learningCareCms', 'dashboard');
  const snapshot = await getDoc(contentRef);
  if (!snapshot.exists()) return null;
  return { id: snapshot.id, ...snapshot.data() } as CmsDashboardContent;
}

// ─── Notifications ───

export async function getFamilyNotifications(userId: string): Promise<FamilyNotification[]> {
  const notificationsRef = collection(db, 'familyNotifications', userId, 'items');
  const snapshot = await getDocs(query(notificationsRef, orderBy('createdAt', 'desc'), limit(30)));
  return snapshot.docs.map((item) => item.data() as FamilyNotification);
}

// ─── Parent-Student Link Request ───

export async function requestParentStudentLink(parentUserId: string, request: ParentStudentLinkRequest) {
  const requestsRef = collection(db, 'parentStudentLinkRequests');
  return addDoc(requestsRef, {
    parentUserId,
    studentCode: request.studentCode.trim().toUpperCase(),
    relationship: request.relationship,
    phoneLast4: request.phoneLast4.trim(),
    status: 'pending',
    source: 'learningcare_web',
    createdAt: serverTimestamp(),
  });
}

// ─── CMS public content ───

export async function getActiveCmsAnnouncements(): Promise<CmsAnnouncement[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'learningCareCmsAnnouncements'),
        where('isActive', '==', true),
        limit(20),
      ),
    );
    const now = new Date().toISOString();
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() }) as CmsAnnouncement)
      .filter((a) => {
        // CMS uses publishAt/expireAt; fallback to startAt/endAt for compatibility
        const publish = a.publishAt ?? a.startAt;
        const expire = a.expireAt ?? a.endAt;
        if (publish && String(publish) > now) return false;
        if (expire && String(expire) < now) return false;
        return true;
      });
  } catch {
    return [];
  }
}

// ─── Goals / Badges / Rewards (Phase 2 — real data) ───

export async function getStudentGoals(studentId: string): Promise<StudentGoal[]> {
  const goalsRef = collection(db, 'studentGoals', studentId, 'items');
  const snapshot = await getDocs(query(goalsRef, limit(50)));
  return snapshot.docs.map((item) => item.data() as StudentGoal);
}

export async function getStudentBadges(studentId: string): Promise<StudentBadge[]> {
  const badgesRef = collection(db, 'studentBadges', studentId, 'items');
  const snapshot = await getDocs(query(badgesRef, limit(50)));
  return snapshot.docs.map((item) => item.data() as StudentBadge);
}

export async function getStudentRewardPoints(studentId: string): Promise<StudentRewardPoints | null> {
  const pointsRef = doc(db, 'studentRewardPoints', studentId);
  const snapshot = await getDoc(pointsRef);
  return snapshot.exists() ? (snapshot.data() as StudentRewardPoints) : null;
}
