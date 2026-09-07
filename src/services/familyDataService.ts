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
  // The active parent↔student link is the authorization index. Do not list the
  // entire familyStudentViews collection: stale projections from a historical
  // cross-tenant collision (for example STU001 in two centers) must never become
  // visible merely because they still exist under the family document.
  const linksRef = collection(db, 'parentStudentLinks');
  const linksSnapshot = await getDocs(
    query(linksRef, where('parentUserId', '==', parentUserId), limit(100)),
  );

  type ScopedLink = {
    id: string;
    familyId: string;
    studentId: string;
    sourceTenantId: string;
    canonical: boolean;
  };

  const scopedLinks = new Map<string, ScopedLink>();
  for (const linkDoc of linksSnapshot.docs) {
    const link = linkDoc.data() as Record<string, unknown>;
    if (String(link.status || '').toLowerCase() !== 'active') continue;

    const studentId = String(link.studentId || link.student_id || '').trim();
    const sourceTenantId = String(link.sourceTenantId || '').trim();
    if (!studentId || !sourceTenantId) continue; // fail closed for ambiguous legacy links

    const familyId = String(link.familyId || link.family_id || parentUserId).trim() || parentUserId;
    const key = `${sourceTenantId}::${studentId}`;
    const canonicalLinkId = `${parentUserId}__${sourceTenantId}__${studentId}`;
    const candidate: ScopedLink = {
      id: linkDoc.id,
      familyId,
      studentId,
      sourceTenantId,
      canonical: linkDoc.id === canonicalLinkId,
    };
    const current = scopedLinks.get(key);
    if (!current || (candidate.canonical && !current.canonical)) {
      scopedLinks.set(key, candidate);
    }
  }

  const views = await Promise.all([...scopedLinks.values()].map(async (link) => {
    const canonicalViewId = `${link.sourceTenantId}__${link.studentId}`;
    const canonicalRef = doc(db, 'familyStudentViews', link.familyId, 'students', canonicalViewId);
    const canonicalSnap = await getDoc(canonicalRef);

    if (canonicalSnap.exists()) {
      const view = canonicalSnap.data() as LinkedStudentSummary;
      if (
        String(view.studentId || '').trim() === link.studentId
        && String(view.sourceTenantId || '').trim() === link.sourceTenantId
      ) {
        return view;
      }
    }

    // Safe compatibility fallback: a legacy raw-id view is accepted only when
    // the document itself carries the exact tenant from the active link.
    const legacyRef = doc(db, 'familyStudentViews', link.familyId, 'students', link.studentId);
    const legacySnap = await getDoc(legacyRef);
    if (!legacySnap.exists()) return null;

    const legacyView = legacySnap.data() as LinkedStudentSummary;
    if (
      String(legacyView.studentId || '').trim() !== link.studentId
      || String(legacyView.sourceTenantId || '').trim() !== link.sourceTenantId
    ) {
      return null;
    }
    return legacyView;
  }));

  return views
    .filter((view): view is LinkedStudentSummary => Boolean(view))
    .sort((a, b) => String(a.studentName || '').localeCompare(String(b.studentName || ''), 'vi'));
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
    tenantCode: request.tenantCode.trim().toLowerCase(),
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

// ─── Goals / Badges / Rewards (tenant-scoped canonical views) ───

function scopedStudentKey(sourceTenantId: string, studentId: string): string {
  const tenant = sourceTenantId.trim();
  const student = studentId.trim();
  if (!tenant || !student || tenant.includes('/') || student.includes('/')) {
    throw new Error('Invalid tenant/student key.');
  }
  return `${tenant}__${student}`;
}

function belongsToStudentTenant(
  value: { studentId?: string; sourceTenantId?: string } | null | undefined,
  studentId: string,
  sourceTenantId: string,
): boolean {
  return Boolean(
    value
    && value.studentId === studentId
    && value.sourceTenantId === sourceTenantId,
  );
}

async function getScopedStudentItems<T extends { studentId?: string; sourceTenantId?: string }>(
  collectionName: 'studentGoals' | 'studentBadges',
  studentId: string,
  sourceTenantId: string,
): Promise<T[]> {
  const canonicalRef = collection(
    db,
    collectionName,
    scopedStudentKey(sourceTenantId, studentId),
    'items',
  );
  const canonical = await getDocs(query(
    canonicalRef,
    where('studentId', '==', studentId),
    where('sourceTenantId', '==', sourceTenantId),
    limit(50),
  ));
  const canonicalItems = canonical.docs
    .map((item) => item.data() as T)
    .filter((item) => belongsToStudentTenant(item, studentId, sourceTenantId));

  if (canonicalItems.length > 0) return canonicalItems;

  // Backward compatibility only. Never surface a legacy record belonging to
  // another tenant even when the raw student id collides (e.g. STU001).
  try {
    const legacyRef = collection(db, collectionName, studentId, 'items');
    const legacy = await getDocs(query(
      legacyRef,
      where('studentId', '==', studentId),
      where('sourceTenantId', '==', sourceTenantId),
      limit(50),
    ));
    return legacy.docs
      .map((item) => item.data() as T)
      .filter((item) => belongsToStudentTenant(item, studentId, sourceTenantId));
  } catch {
    return [];
  }
}

export async function getStudentGoals(
  studentId: string,
  sourceTenantId: string,
): Promise<StudentGoal[]> {
  return getScopedStudentItems<StudentGoal>('studentGoals', studentId, sourceTenantId);
}

export async function getStudentBadges(
  studentId: string,
  sourceTenantId: string,
): Promise<StudentBadge[]> {
  return getScopedStudentItems<StudentBadge>('studentBadges', studentId, sourceTenantId);
}

export async function getStudentRewardPoints(
  studentId: string,
  sourceTenantId: string,
): Promise<StudentRewardPoints | null> {
  const canonicalRef = doc(
    db,
    'studentRewardPoints',
    scopedStudentKey(sourceTenantId, studentId),
  );
  try {
    const canonical = await getDoc(canonicalRef);
    if (canonical.exists()) {
      const data = canonical.data() as StudentRewardPoints;
      return belongsToStudentTenant(data, studentId, sourceTenantId) ? data : null;
    }
  } catch {
    // Missing/legacy canonical docs may be denied by resource-based rules.
  }

  try {
    const legacy = await getDoc(doc(db, 'studentRewardPoints', studentId));
    if (!legacy.exists()) return null;
    const data = legacy.data() as StudentRewardPoints;
    return belongsToStudentTenant(data, studentId, sourceTenantId) ? data : null;
  } catch {
    return null;
  }
}
