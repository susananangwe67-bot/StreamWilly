import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { EngagementTargetType, FeedbackCategory } from './types/streamwilly';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

function createFirestoreInstance() {
  try {
    return initializeFirestore(
      app,
      { experimentalForceLongPolling: true },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);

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
  if (typeof window === 'undefined') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (retryError) {
        if (
          retryError instanceof Error &&
          retryError.message.includes('the client is offline')
        ) {
          console.error('Please check your Firebase configuration.');
        }
      }
    }
  }
}
void testConnection();

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || 'item';
}

export async function syncCommentToFirestore(params: {
  commentId: string;
  targetId: string;
  targetType: EngagementTargetType;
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
  targetType: EngagementTargetType;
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
