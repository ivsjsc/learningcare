import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache } from 'firebase/firestore';

export const firebaseConfig = {
  apiKey:            import.meta.env.VITE_FIREBASE_API_KEY            ?? 'AIzaSyAZMIpM5t5PJBMj09H2TexuLTYoRU7a5-c',
  authDomain:        import.meta.env.VITE_FIREBASE_AUTH_DOMAIN        ?? 'ivscentercare.firebaseapp.com',
  projectId:         import.meta.env.VITE_FIREBASE_PROJECT_ID         ?? 'ivscentercare',
  storageBucket:     import.meta.env.VITE_FIREBASE_STORAGE_BUCKET     ?? 'ivscentercare.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '139038680889',
  appId:             import.meta.env.VITE_FIREBASE_APP_ID             ?? '1:139038680889:web:3346944836f161ed70eae8',
  measurementId:     import.meta.env.VITE_FIREBASE_MEASUREMENT_ID     ?? 'G-NGWQZYN77P',
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
export const db = initializeFirestore(app, {
  ignoreUndefinedProperties: true,
  localCache: persistentLocalCache({ cacheSizeBytes: 10 * 1024 * 1024 }),
});
