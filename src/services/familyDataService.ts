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
  AttendanceSummary,
  FamilyNotification,
  LinkedStudentSummary,
  ParentStudentLinkRequest,
  ScheduleSession,
  StudentLearningPath,
  VoucherWalletItem,
} from '../types/learningcare';

const asId = <T extends object>(id: string, data: T) => ({ id, ...data });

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

export async function getStudentLearningPath(studentId: string): Promise<StudentLearningPath | null> {
  const pathRef = doc(db, 'studentLearningPaths', studentId);
  const snapshot = await getDoc(pathRef);
  return snapshot.exists() ? (snapshot.data() as StudentLearningPath) : null;
}

export async function getAttendanceSummary(studentId: string): Promise<AttendanceSummary | null> {
  const summaryRef = doc(db, 'studentAttendanceSummaries', studentId);
  const snapshot = await getDoc(summaryRef);
  return snapshot.exists() ? (snapshot.data() as AttendanceSummary) : null;
}

export async function getVoucherWallet(userId: string): Promise<VoucherWalletItem[]> {
  const walletRef = collection(db, 'voucherWallets');
  const snapshot = await getDocs(query(walletRef, where('ownerUserId', '==', userId), limit(50)));
  return snapshot.docs.map((item) => asId(item.id, item.data() as Omit<VoucherWalletItem, 'id'>));
}

export async function getFamilyNotifications(userId: string): Promise<FamilyNotification[]> {
  const notificationsRef = collection(db, 'familyNotifications', userId, 'items');
  const snapshot = await getDocs(query(notificationsRef, orderBy('createdAt', 'desc'), limit(30)));
  return snapshot.docs.map((item) => asId(item.id, item.data() as Omit<FamilyNotification, 'id'>));
}

export async function getStudentSchedule(studentId: string): Promise<ScheduleSession[]> {
  const sessionsRef = collection(db, 'studentScheduleViews', studentId, 'sessions');
  const snapshot = await getDocs(query(sessionsRef, orderBy('startTime', 'desc'), limit(60)));
  return snapshot.docs.map((item) => asId(item.id, item.data() as Omit<ScheduleSession, 'id'>));
}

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
