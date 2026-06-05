import {
  User,
  browserLocalPersistence,
  onAuthStateChanged,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { auth, googleProvider } from './client';
import type { LearningCareRole } from '../types/learningcare';
import { generateLearningCareStudentEmail } from '../utils/learningCareAccount';

export const configureAuthPersistence = () => setPersistence(auth, browserLocalPersistence);

export const signInLearningCareWithEmail = (email: string, password: string) =>
  signInWithEmailAndPassword(auth, email, password);

export const signInLearningCareStudentWithCode = (
  tenantCode: string,
  studentCode: string,
  password: string,
) => signInWithEmailAndPassword(
  auth,
  generateLearningCareStudentEmail({ tenantCode, studentCode }),
  password,
);

export const signInLearningCareWithGoogle = () => signInWithPopup(auth, googleProvider);

export const signOutLearningCare = () => signOut(auth);

export const resetLearningCarePassword = (email: string) =>
  sendPasswordResetEmail(auth, email);

export const onLearningCareAuthState = (callback: (user: User | null) => void) =>
  onAuthStateChanged(auth, callback);

export async function getLearningCareRole(user: User): Promise<LearningCareRole | null> {
  const token = await user.getIdTokenResult();
  const role = token.claims.learningCareRole ?? token.claims.role;

  if (role === 'PARENT' || role === 'STUDENT') {
    return role;
  }

  return null;
}
