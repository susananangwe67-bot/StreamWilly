import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  getAuth,
  getRedirectResult,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  deleteDoc,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { FeedbackCategory } from './types/streamwilly';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
void setPersistence(auth, browserLocalPersistence).catch(() => {});
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function isRunningInIframe(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}

export const OWNER_ADMIN_EMAIL = 'susananangwe67@gmail.com';

export function isOwnerAdminEmail(email?: string | null): boolean {
  return typeof email === 'string' && email.trim().toLowerCase() === OWNER_ADMIN_EMAIL;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

function mapGoogleAuthError(err: unknown, inIframe: boolean): Error {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';

  if (
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-environment' ||
    (inIframe && code === 'auth/cancelled-popup-request')
  ) {
    return new Error(
      inIframe
        ? 'Google Sign-In popup is blocked inside Preview. Tap "Open in Browser Tab" below or open from the ⋯ menu.'
        : 'Google Sign-In popup was blocked. Please allow popups for this site and try again.'
    );
  }

  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return new Error(
      `Domain "${host}" is not authorized for Google Sign-In yet. Open the AI Studio app URL or add it in Firebase Console → Authentication → Authorized domains.`
    );
  }

  if (code === 'auth/popup-closed-by-user') {
    return new Error('Google Sign-In window was closed before finishing.');
  }

  if (code === 'auth/operation-not-allowed') {
    return new Error('Google Sign-In provider is not enabled in Firebase Authentication.');
  }

  if (code === 'auth/network-request-failed') {
    return new Error('Network error reaching Google Sign-In. Check your internet connection.');
  }

  return new Error(
    err instanceof Error && err.message
      ? err.message
      : 'Google Sign-In could not open here. Try opening the app in a Chrome tab.'
  );
}

export function subscribeFirebaseAuth(
  callback: (user: User | null, ready: boolean, redirectError?: string) => void
): () => void {
  void getRedirectResult(auth).catch((err: unknown) => {
    callback(auth.currentUser, true, mapGoogleAuthError(err, isRunningInIframe()).message);
  });
  return onAuthStateChanged(auth, (user) => {
    callback(user, true);
  });
}

export async function signInWithGooglePopup(): Promise<User> {
  const inIframe = isRunningInIframe();
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';

    if (
      (code === 'auth/popup-blocked' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/operation-not-supported-in-this-environment') &&
      !inIframe
    ) {
      await signInWithRedirect(auth, googleProvider);
      throw new Error('Redirecting to Google Sign-In...');
    }

    throw mapGoogleAuthError(err, inIframe);
  }
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || 'item';
}

export async function syncCommentToFirestore(params: {
  commentId: string;
  targetId: string;
  targetType: 'movie' | 'series';
  authorName: string;
  text: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const docId = sanitizeId(params.commentId);
  const path = 'comments';
  try {
    await setDoc(doc(db, path, docId), {
      targetId: sanitizeId(params.targetId),
      targetType: params.targetType,
      userId: user.uid,
      authorName: params.authorName.trim().slice(0, 60) || 'Viewer',
      text: params.text.trim().slice(0, 500),
      visibility: 'public',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${docId}`);
  }
}

export async function syncLikeToFirestore(params: {
  targetId: string;
  targetType: 'movie' | 'series';
  liked: boolean;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const docId = sanitizeId(`${user.uid}_${params.targetId}`);
  const path = 'likes';
  try {
    if (params.liked) {
      await setDoc(doc(db, path, docId), {
        targetId: sanitizeId(params.targetId),
        targetType: params.targetType,
        userId: user.uid,
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(doc(db, path, docId));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${docId}`);
  }
}

export async function syncSubscriptionToFirestore(subscribed: boolean): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const docId = sanitizeId(`sub_${user.uid}`);
  const path = 'subscriptions';
  try {
    if (subscribed) {
      await setDoc(doc(db, path, docId), {
        channelHandle: '@StreamWilly',
        userId: user.uid,
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(doc(db, path, docId));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${docId}`);
  }
}

export async function syncFeedbackToFirestore(params: {
  feedbackId: string;
  authorName: string;
  category: FeedbackCategory;
  message: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const docId = sanitizeId(params.feedbackId);
  const path = 'feedback';
  try {
    await setDoc(doc(db, path, docId), {
      userId: user.uid,
      authorName: params.authorName.trim().slice(0, 60) || 'Viewer',
      category: params.category,
      message: params.message.trim().slice(0, 1000),
      status: 'open',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${docId}`);
  }
}

export async function syncRequestToFirestore(params: {
  requestId: string;
  requesterName: string;
  trailerId: string;
  title: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const docId = sanitizeId(params.requestId);
  const path = 'requests';
  try {
    await setDoc(doc(db, path, docId), {
      userId: user.uid,
      requesterName: params.requesterName.trim().slice(0, 60) || 'Viewer',
      trailerId: sanitizeId(params.trailerId),
      title: params.title.trim().slice(0, 160),
      status: 'pending',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${docId}`);
  }
}

export async function fetchMyFirestoreRequestsCount(): Promise<number> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return 0;
  const path = 'requests';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', user.uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.size;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
