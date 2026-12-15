import type { Firestore } from 'firebase/firestore';
import { FirebaseInterviewSession, AssignedPdfDocument } from '../types';
import { initialPdfDocuments } from '../data/initialPdfs';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

const isRealFirebaseConfigured =
  Boolean(import.meta.env.VITE_FIREBASE_PROJECT_ID) &&
  import.meta.env.VITE_FIREBASE_PROJECT_ID !== 'codexa-platform-demo';

let firestorePromise: Promise<{
  db: Firestore;
  doc: typeof import('firebase/firestore').doc;
  setDoc: typeof import('firebase/firestore').setDoc;
} | null> | null = null;

/**
 * Lazy-load Firebase SDK only when real Firestore credentials exist.
 * Prevents bundling the Firestore client SDK on initial load when using local persistence.
 */
async function getFirestoreAdapter() {
  if (!isRealFirebaseConfigured) return null;
  if (!firestorePromise) {
    firestorePromise = (async () => {
      try {
        const [{ initializeApp, getApps, getApp }, firestoreMod] = await Promise.all([
          import('firebase/app'),
          import('firebase/firestore'),
        ]);
        const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
        return {
          db: firestoreMod.getFirestore(app),
          doc: firestoreMod.doc,
          setDoc: firestoreMod.setDoc,
        };
      } catch (err) {
        console.warn('Firebase initialization notice: using local-first storage adapter.', err);
        return null;
      }
    })();
  }
  return firestorePromise;
}

const LOCAL_STORAGE_SESSIONS_KEY = 'codexa_firebase_interview_sessions';
const LOCAL_STORAGE_PDFS_KEY = 'codexa_firebase_assigned_pdfs';

const getStoredSessions = (): FirebaseInterviewSession[] => {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_SESSIONS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const saveStoredSessions = (sessions: FirebaseInterviewSession[]) => {
  try {
    localStorage.setItem(LOCAL_STORAGE_SESSIONS_KEY, JSON.stringify(sessions));
  } catch (e) {
    console.error('Error saving sessions to local storage:', e);
  }
};

export const getStoredPdfs = (): AssignedPdfDocument[] => {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_PDFS_KEY);
    if (!raw) {
      localStorage.setItem(LOCAL_STORAGE_PDFS_KEY, JSON.stringify(initialPdfDocuments));
      return initialPdfDocuments;
    }
    return JSON.parse(raw);
  } catch {
    return initialPdfDocuments;
  }
};

export const saveStoredPdfs = (pdfs: AssignedPdfDocument[]) => {
  try {
    localStorage.setItem(LOCAL_STORAGE_PDFS_KEY, JSON.stringify(pdfs));
  } catch (e) {
    console.error('Error saving pdfs to local storage:', e);
  }
};

export async function saveInterviewSessionToFirebase(
  session: FirebaseInterviewSession
): Promise<{ success: boolean; id: string; storageTarget: 'firebase-firestore' | 'firebase-local' }> {
  const existing = getStoredSessions();
  const index = existing.findIndex((s) => s.id === session.id);
  const sessionWithFlag: FirebaseInterviewSession = {
    ...session,
    savedToFirebase: true,
  };

  if (index >= 0) {
    existing[index] = sessionWithFlag;
  } else {
    existing.unshift(sessionWithFlag);
  }
  saveStoredSessions(existing);

  const adapter = await getFirestoreAdapter();
  if (adapter) {
    try {
      const sessionRef = adapter.doc(adapter.db, 'interview_sessions', session.id);
      await adapter.setDoc(sessionRef, {
        ...sessionWithFlag,
        updatedAt: new Date().toISOString(),
      });
      return { success: true, id: session.id, storageTarget: 'firebase-firestore' };
    } catch (firebaseErr) {
      console.warn('Firestore write failed, falling back to local store:', firebaseErr);
    }
  }

  return { success: true, id: session.id, storageTarget: 'firebase-local' };
}

export async function savePdfDocumentToFirebase(
  pdf: AssignedPdfDocument
): Promise<{ success: boolean; id: string }> {
  const currentPdfs = getStoredPdfs();
  const idx = currentPdfs.findIndex((p) => p.id === pdf.id);
  if (idx >= 0) {
    currentPdfs[idx] = pdf;
  } else {
    currentPdfs.unshift(pdf);
  }
  saveStoredPdfs(currentPdfs);

  const adapter = await getFirestoreAdapter();
  if (adapter) {
    try {
      const pdfRef = adapter.doc(adapter.db, 'assigned_pdfs', pdf.id);
      await adapter.setDoc(pdfRef, { ...pdf, updatedAt: new Date().toISOString() });
    } catch (err) {
      console.warn('Firestore PDF save warning:', err);
    }
  }

  return { success: true, id: pdf.id };
}
