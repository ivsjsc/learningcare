import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache } from 'firebase/firestore';

const viteEnv = import.meta as ImportMeta & { env: Record<string, string | undefined> };
const getEnv = (key: string, fallback: string) => viteEnv.env[key] ?? fallback;

export const firebaseConfig = {
  apiKey: getEnv('VITE_FIREBASE_API_KEY', 'AIzaSyAZMIpM5t5PJBMj09H2TexuLTYoRU7a5-c'),
  authDomain: getEnv('VITE_FIREBASE_AUTH_DOMAIN', 'ivscentercare.firebaseapp.com'),
  projectId: getEnv('VITE_FIREBASE_PROJECT_ID', 'ivscentercare'),
  storageBucket: getEnv('VITE_FIREBASE_STORAGE_BUCKET', 'ivscentercare.firebasestorage.app'),
  messagingSenderId: getEnv('VITE_FIREBASE_MESSAGING_SENDER_ID', '139038680889'),
  appId: getEnv('VITE_FIREBASE_APP_ID', '1:139038680889:web:3346944836f161ed70eae8'),
  measurementId: getEnv('VITE_FIREBASE_MEASUREMENT_ID', 'G-NGWQZYN77P'),
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
export const db = initializeFirestore(app, {
  ignoreUndefinedProperties: true,
  localCache: persistentLocalCache({ cacheSizeBytes: 10 * 1024 * 1024 }),
});
