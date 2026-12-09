import { initializeApp } from 'firebase/app';
import { getToken as getAppCheckToken, initializeAppCheck, ReCaptchaV3Provider, type AppCheck } from 'firebase/app-check';
import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
auth.useDeviceLanguage();
void setPersistence(auth, browserLocalPersistence).catch((err) => {
  console.warn('Auth persistence fallback:', err);
});

let appCheckInstance: AppCheck | null = null;
const recaptchaSiteKey =
  (import.meta.env.VITE_RECAPTCHA_SITE_KEY as string | undefined)?.trim() ||
  ((firebaseConfig as { recaptchaSiteKey?: string }).recaptchaSiteKey?.trim() ?? '');

if (typeof window !== 'undefined' && recaptchaSiteKey) {
  try {
    appCheckInstance = initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(recaptchaSiteKey),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (err) {
    console.warn('App Check init skipped:', err);
  }
}

export async function getAppCheckTokenHeader(): Promise<Record<string, string>> {
  if (!appCheckInstance) return {};
  try {
    const res = await getAppCheckToken(appCheckInstance, false);
    return res?.token ? { 'X-Firebase-AppCheck': res.token } : {};
  } catch {
    return {};
  }
}

const WORKSPACE_TOKEN_KEY = 'scorevault_google_workspace_token';
const WORKSPACE_EMAIL_KEY = 'scorevault_google_workspace_email';

export function getWorkspaceAccessToken(): string | null {
  try {
    return window.sessionStorage.getItem(WORKSPACE_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getWorkspaceConnectedEmail(): string | null {
  try {
    return window.sessionStorage.getItem(WORKSPACE_EMAIL_KEY);
  } catch {
    return null;
  }
}

export function clearWorkspaceAccessToken(): void {
  try {
    window.sessionStorage.removeItem(WORKSPACE_TOKEN_KEY);
    window.sessionStorage.removeItem(WORKSPACE_EMAIL_KEY);
  } catch {
    // Ignore storage errors
  }
}

const WORKSPACE_CONSENTED_KEY = 'scorevault_workspace_consented_v1';

export async function connectGoogleWorkspace(): Promise<{ accessToken: string; email: string }> {
  const provider = new GoogleAuthProvider();
  provider.addScope('https://www.googleapis.com/auth/calendar.events');
  provider.addScope('https://www.googleapis.com/auth/tasks');
  provider.addScope('https://www.googleapis.com/auth/forms.body');
  provider.addScope('https://www.googleapis.com/auth/forms.responses.readonly');
  provider.addScope('https://www.googleapis.com/auth/contacts');
  let previouslyConsented = false;
  try {
    previouslyConsented = window.localStorage.getItem(WORKSPACE_CONSENTED_KEY) === '1';
  } catch {
    previouslyConsented = false;
  }
  provider.setCustomParameters(
    previouslyConsented
      ? { include_granted_scopes: 'true' }
      : { include_granted_scopes: 'true', prompt: 'select_account' }
  );

  const result = await signInWithPopup(auth, provider);
  const cred = GoogleAuthProvider.credentialFromResult(result);
  const accessToken = cred?.accessToken || '';
  const email = result.user.email || '';
  if (!accessToken) {
    throw new Error('Google did not return a Workspace access token. Please retry.');
  }
  try {
    window.sessionStorage.setItem(WORKSPACE_TOKEN_KEY, accessToken);
    if (email) window.sessionStorage.setItem(WORKSPACE_EMAIL_KEY, email);
    window.localStorage.setItem(WORKSPACE_CONSENTED_KEY, '1');
  } catch {
    // Ignore storage errors
  }
  return { accessToken, email };
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
};

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIRESTORE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;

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
