import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  DEFAULT_PASS_PLANS,
  DEFAULT_SITE_SETTINGS,
  SEED_EXAMS,
  SEED_QUESTIONS,
  SEED_SUBJECTS,
  SEED_TESTS,
} from '../data/seedPlatform';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  LIMITS,
  type Exam,
  type ExamMode,
  type GradedResult,
  type MockTest,
  type PassPlan,
  type PassPurchase,
  type SanitizedQuestion,
  type SiteSettings,
  type Subject,
  type TestAttempt,
  type TestQuestion,
  type TestType,
  type UserProfile,
} from '../types/platform';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

function makeSlugId(raw: string, prefix: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_\-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 88);
  const rand = Math.random().toString(36).slice(2, 6);
  return `${cleaned || prefix}_${rand}`.slice(0, 128);
}

function makeUniqueId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.slice(0, 128);
}

export function isBootstrapAdminEmail(email: string | null | undefined): boolean {
  return Boolean(email && email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase());
}

export async function checkIsAdmin(user: User): Promise<boolean> {
  if (!user.emailVerified) return false;
  if (isBootstrapAdminEmail(user.email)) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const current = auth.currentUser;
  if (!current) return { 'Content-Type': 'application/json' };
  const token = await current.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

// ============================================================================
// User Profile & Subscriptions
// ============================================================================
export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const safeName = (
    user.displayName?.trim() ||
    user.email?.split('@')[0] ||
    'Learner'
  ).slice(0, 100);
  const safePhoto = (user.photoURL || '').slice(0, 500);

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data() as Partial<UserProfile>;
      // Migrate older v1 profile shape cleanly to v2 schema
      if (data.activePassPlanId === undefined) {
        const legacyExpiry =
          ((data as Record<string, unknown>).passExpiresAt as Timestamp | null) ?? null;
        await setDoc(userRef, {
          uid: user.uid,
          email: (data.email ?? user.email ?? '').slice(0, 200),
          displayName: safeName,
          photoUrl: safePhoto,
          activePassPlanId: '',
          activePassName: '',
          validUntil: legacyExpiry,
          lastPassId: '',
          createdAt: data.createdAt ?? serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      } else if (data.displayName !== safeName || data.photoUrl !== safePhoto) {
        await updateDoc(userRef, {
          displayName: safeName,
          photoUrl: safePhoto,
          updatedAt: serverTimestamp(),
        });
      }
      return {
        uid: user.uid,
        email: data.email ?? (user.email || ''),
        displayName: data.displayName ?? safeName,
        photoUrl: data.photoUrl ?? safePhoto,
        activePassPlanId: data.activePassPlanId ?? '',
        activePassName: data.activePassName ?? '',
        validUntil: data.validUntil ?? ((data as Record<string, unknown>).passExpiresAt as Timestamp | null) ?? null,
        lastPassId: data.lastPassId ?? '',
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      };
    }

    const payload = {
      uid: user.uid,
      email: (user.email || '').slice(0, 200),
      displayName: safeName,
      photoUrl: safePhoto,
      activePassPlanId: '',
      activePassName: '',
      validUntil: null,
      lastPassId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(userRef, payload);
    const created = await getDoc(userRef);
    return created.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export function subscribeToSiteSettings(
  onData: (settings: SiteSettings) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'site_settings', 'global'),
    (snap) => {
      if (snap.exists()) {
        onData({ ...DEFAULT_SITE_SETTINGS, ...(snap.data() as Partial<SiteSettings>) });
      } else {
        onData(DEFAULT_SITE_SETTINGS);
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, 'site_settings/global');
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeToPassPlans(
  includeInactive: boolean,
  onData: (plans: PassPlan[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = includeInactive
    ? collection(db, 'pass_plans')
    : query(collection(db, 'pass_plans'), where('isActive', '==', true));

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as PassPlan)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.priceInr - b.priceInr);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'pass_plans');
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeToExams(
  includeInactive: boolean,
  onData: (exams: Exam[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = includeInactive
    ? collection(db, 'exams')
    : query(collection(db, 'exams'), where('isActive', '==', true));

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as Exam)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'exams');
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeToSubjects(
  onData: (subjects: Subject[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'subjects'), where('sortOrder', '>=', 0));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as Subject)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'subjects');
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeToTests(
  includeUnpublished: boolean,
  onData: (tests: MockTest[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = includeUnpublished
    ? collection(db, 'tests')
    : query(collection(db, 'tests'), where('isPublished', '==', true));

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as MockTest)
        .sort((a, b) => (b.isFreeSample ? 1 : 0) - (a.isFreeSample ? 1 : 0) || a.title.localeCompare(b.title));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'tests');
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeToUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data() as Partial<UserProfile>;
      onData({
        uid,
        email: data.email ?? '',
        displayName: data.displayName ?? 'Learner',
        photoUrl: data.photoUrl ?? '',
        activePassPlanId: data.activePassPlanId ?? '',
        activePassName: data.activePassName ?? '',
        validUntil:
          data.validUntil ??
          ((data as Record<string, unknown>).passExpiresAt as Timestamp | null) ??
          null,
        lastPassId: data.lastPassId ?? '',
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, `users/${uid}`);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeToUserAttempts(
  uid: string,
  onData: (attempts: TestAttempt[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'attempts'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as TestAttempt)
        .sort((a, b) => (b.completedAt?.toMillis?.() ?? 0) - (a.completedAt?.toMillis?.() ?? 0));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'attempts');
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeToUserPasses(
  uid: string,
  onData: (passes: PassPurchase[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'passes'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as PassPurchase)
        .sort((a, b) => (b.purchasedAt?.toMillis?.() ?? 0) - (a.purchasedAt?.toMillis?.() ?? 0));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'passes');
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

// ============================================================================
// Admin-Only Subscriptions (Overview, Users, All Passes & Attempts)
// ============================================================================
export function subscribeToAllUsersAdmin(
  onData: (users: UserProfile[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'users'),
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as UserProfile)
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'users');
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeToAllPassesAdmin(
  onData: (passes: PassPurchase[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'passes'),
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as PassPurchase)
        .sort((a, b) => (b.purchasedAt?.toMillis?.() ?? 0) - (a.purchasedAt?.toMillis?.() ?? 0));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'passes');
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeToAllAttemptsAdmin(
  onData: (attempts: TestAttempt[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'attempts'),
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as TestAttempt)
        .sort((a, b) => (b.completedAt?.toMillis?.() ?? 0) - (a.completedAt?.toMillis?.() ?? 0));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'attempts');
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

// ============================================================================
// Seed Platform Demo Data (Idempotent — Admin Only)
// ============================================================================
export async function seedFullPlatformData(): Promise<boolean> {
  try {
    const batch = writeBatch(db);
    let wroteSomething = false;

    const settingsRef = doc(db, 'site_settings', 'global');
    const settingsSnap = await getDoc(settingsRef);
    if (!settingsSnap.exists()) {
      batch.set(settingsRef, {
        ...DEFAULT_SITE_SETTINGS,
        updatedAt: serverTimestamp(),
      });
      wroteSomething = true;
    }

    for (const plan of DEFAULT_PASS_PLANS) {
      const ref = doc(db, 'pass_plans', plan.id);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        batch.set(ref, { ...plan, updatedAt: serverTimestamp() });
        wroteSomething = true;
      }
    }

    for (const exam of SEED_EXAMS) {
      const ref = doc(db, 'exams', exam.id);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        batch.set(ref, {
          ...exam,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        wroteSomething = true;
      }
    }

    for (const subject of SEED_SUBJECTS) {
      const ref = doc(db, 'subjects', subject.id);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        batch.set(ref, {
          ...subject,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        wroteSomething = true;
      }
    }

    for (const test of SEED_TESTS) {
      const ref = doc(db, 'tests', test.id);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        batch.set(ref, {
          ...test,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        wroteSomething = true;
      }
    }

    for (let i = 0; i < SEED_QUESTIONS.length; i += 1) {
      const q = SEED_QUESTIONS[i];
      const ref = doc(db, 'tests', q.testId, 'questions', q.id);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        batch.set(ref, {
          ...q,
          orderIndex: i,
          isPublished: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        wroteSomething = true;
      }
    }

    if (wroteSomething) {
      await batch.commit();
    }
    return wroteSomething;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'platform_seed');
  }
}

// ============================================================================
// Exam Session Preparation & Server-Side Grading
// ============================================================================
export async function fetchQuestionsForTest(
  test: MockTest,
  isBootAdmin: boolean
): Promise<TestQuestion[]> {
  const path = `tests/${test.id}/questions`;
  try {
    const q = isBootAdmin
      ? collection(db, 'tests', test.id, 'questions')
      : test.isFreeSample
      ? query(
          collection(db, 'tests', test.id, 'questions'),
          where('isPublished', '==', true),
          where('testId', '==', test.id),
          where('isFreeSample', '==', true)
        )
      : query(
          collection(db, 'tests', test.id, 'questions'),
          where('isPublished', '==', true),
          where('testId', '==', test.id)
        );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as TestQuestion)
      .sort((a, b) => a.orderIndex - b.orderIndex);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function prepareServerExamSession(
  test: MockTest,
  rawQuestions: TestQuestion[]
): Promise<{ sessionId: string; questions: SanitizedQuestion[] }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/exam/prepare', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      testId: test.id,
      positiveMarks: test.positiveMarks,
      negativeMarks: test.negativeMarks,
      benchmarkAvgScore: test.benchmarkAvgScore,
      benchmarkTopperScore: test.benchmarkTopperScore,
      questions: rawQuestions.map((q) => ({
        id: q.id,
        topic: q.topic,
        prompt: q.prompt,
        options: q.options,
        correctIndex: q.correctIndex,
        explanation: q.explanation,
      })),
    }),
  });

  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Failed to prepare exam session.');
  }

  return (await res.json()) as { sessionId: string; questions: SanitizedQuestion[] };
}

export async function fetchTestBenchmarkScores(testId: string): Promise<number[]> {
  try {
    const q = query(
      collection(db, 'test_scores'),
      where('isPublicBenchmark', '==', true),
      where('testId', '==', testId)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => Number((d.data() as { score: number }).score))
      .filter((n) => Number.isFinite(n));
  } catch {
    return [];
  }
}

export async function gradeExamOnServer(params: {
  sessionId: string;
  test: MockTest;
  answers: Record<string, number>;
  durationSeconds: number;
  fallbackQuestions: TestQuestion[];
}): Promise<GradedResult> {
  const peerScores = await fetchTestBenchmarkScores(params.test.id);
  const headers = await getAuthHeaders();

  const res = await fetch('/api/exam/grade', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      sessionId: params.sessionId,
      answers: params.answers,
      durationSeconds: params.durationSeconds,
      peerScores,
      fallbackConfig: {
        testId: params.test.id,
        positiveMarks: params.test.positiveMarks,
        negativeMarks: params.test.negativeMarks,
        benchmarkAvgScore: params.test.benchmarkAvgScore,
        benchmarkTopperScore: params.test.benchmarkTopperScore,
        questions: params.fallbackQuestions.map((q) => ({
          id: q.id,
          topic: q.topic,
          prompt: q.prompt,
          options: q.options,
          correctIndex: q.correctIndex,
          explanation: q.explanation,
        })),
      },
    }),
  });

  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Unable to grade test submission.');
  }

  return (await res.json()) as GradedResult;
}

export async function saveTestAttemptAndScore(params: {
  userId: string;
  test: MockTest;
  examName: string;
  mode: ExamMode;
  result: GradedResult;
}): Promise<void> {
  const attemptId = makeUniqueId('att');
  const scoreId = makeUniqueId('scr');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'attempts', attemptId), {
      id: attemptId,
      userId: params.userId,
      testId: params.test.id,
      examId: params.test.examId,
      testTitle: params.test.title.slice(0, LIMITS.testTitleMax),
      examName: params.examName.slice(0, LIMITS.examNameMax),
      mode: params.mode,
      score: params.result.score,
      maxScore: params.result.maxScore,
      correctCount: params.result.correctCount,
      incorrectCount: params.result.incorrectCount,
      skippedCount: params.result.skippedCount,
      accuracyPct: params.result.accuracyPct,
      percentile: params.result.percentile,
      durationSeconds: params.result.durationSeconds,
      status: 'completed',
      completedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'test_scores', scoreId), {
      id: scoreId,
      testId: params.test.id,
      userId: params.userId,
      score: params.result.score,
      maxScore: params.result.maxScore,
      isPublicBenchmark: true,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `attempts/${attemptId}`);
  }
}

// ============================================================================
// Razorpay / Demo Pass Checkout & Atomic Firestore Pass Activation
// ============================================================================
export interface PaymentConfigResponse {
  razorpayConfigured: boolean;
  keyId: string | null;
}

export async function fetchPaymentConfig(): Promise<PaymentConfigResponse> {
  const res = await fetch('/api/payments/config');
  if (!res.ok) return { razorpayConfigured: false, keyId: null };
  return (await res.json()) as PaymentConfigResponse;
}

export interface CreateOrderResponse {
  mode: 'razorpay' | 'demo';
  orderId: string;
  amount: number;
  currency: string;
  keyId: string | null;
  planId: string;
  planName: string;
}

export async function createPaymentOrder(plan: PassPlan): Promise<CreateOrderResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/payments/create-order', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      planId: plan.id,
      planName: plan.name,
      priceInr: Math.floor(plan.priceInr),
      durationDays: Math.floor(plan.durationDays),
    }),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Could not initiate payment order.');
  }
  return (await res.json()) as CreateOrderResponse;
}

export async function verifyPaymentOrder(payload: {
  mode: 'razorpay' | 'demo';
  orderId: string;
  paymentId?: string;
  signature?: string;
}): Promise<{ verified: boolean; provider: 'razorpay' | 'demo'; orderId: string; paymentId: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/payments/verify', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Payment verification failed.');
  }
  return (await res.json()) as {
    verified: boolean;
    provider: 'razorpay' | 'demo';
    orderId: string;
    paymentId: string;
  };
}

export async function activatePassInFirestore(params: {
  profile: UserProfile;
  plan: PassPlan;
  provider: 'razorpay' | 'demo';
  orderId: string;
  paymentId: string;
}): Promise<PassPurchase> {
  const passId = makeUniqueId('pass');
  const nowMs = Date.now();
  const existingExpiryMs = params.profile.validUntil ? params.profile.validUntil.toMillis() : 0;
  const baseMs = existingExpiryMs > nowMs ? existingExpiryMs : nowMs;
  const validUntil = Timestamp.fromMillis(
    baseMs + Math.floor(params.plan.durationDays) * 24 * 60 * 60 * 1000
  );

  const passDoc = {
    id: passId,
    userId: params.profile.uid,
    userEmail: params.profile.email.slice(0, 200),
    planId: params.plan.id,
    planName: params.plan.name.slice(0, 100),
    amountInr: Math.floor(params.plan.priceInr),
    durationDays: Math.floor(params.plan.durationDays),
    paymentProvider: params.provider,
    razorpayOrderId: params.orderId.slice(0, 128),
    razorpayPaymentId: params.paymentId.slice(0, 128),
    status: 'active' as const,
    purchasedAt: serverTimestamp(),
    validUntil,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'passes', passId), passDoc);
    batch.update(doc(db, 'users', params.profile.uid), {
      activePassPlanId: params.plan.id,
      activePassName: params.plan.name.slice(0, 100),
      validUntil,
      lastPassId: passId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      ...passDoc,
      purchasedAt: Timestamp.fromMillis(nowMs),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `passes/${passId}`);
  }
}

export function loadRazorpayCheckoutScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if ((window as unknown as Record<string, unknown>).Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

// ============================================================================
// Admin CRUD: Site Settings, Pass Plans, Exams, Subjects, Tests, Questions, Users
// ============================================================================
export async function saveSiteSettings(settings: Omit<SiteSettings, 'updatedAt'>): Promise<void> {
  try {
    await setDoc(doc(db, 'site_settings', 'global'), {
      siteTitle: settings.siteTitle.trim().slice(0, LIMITS.siteTitleMax),
      heroHeadline: settings.heroHeadline.trim().slice(0, LIMITS.heroHeadlineMax),
      heroSubtitle: settings.heroSubtitle.trim().slice(0, LIMITS.heroSubtitleMax),
      announcementText: settings.announcementText.trim().slice(0, LIMITS.announcementMax),
      showAnnouncement: Boolean(settings.showAnnouncement),
      freeTrialLimit: Math.max(0, Math.min(50, Math.floor(settings.freeTrialLimit))),
      maintenanceMode: Boolean(settings.maintenanceMode),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'site_settings/global');
  }
}

export async function upsertPassPlan(
  plan: Omit<PassPlan, 'id' | 'updatedAt'> & { id?: string }
): Promise<string> {
  const planId = plan.id?.trim() || makeSlugId(plan.name, 'plan');
  const highlights = plan.highlights
    .map((h) => h.trim().slice(0, 160))
    .filter(Boolean)
    .slice(0, 8);
  try {
    await setDoc(doc(db, 'pass_plans', planId), {
      id: planId,
      name: plan.name.trim().slice(0, LIMITS.planNameMax),
      description: plan.description.trim().slice(0, LIMITS.planDescMax),
      priceInr: Math.max(1, Math.min(100000, Math.floor(plan.priceInr))),
      durationDays: Math.max(1, Math.min(3650, Math.floor(plan.durationDays))),
      isActive: Boolean(plan.isActive),
      isPopular: Boolean(plan.isPopular),
      sortOrder: Math.max(0, Math.min(1000, Math.floor(plan.sortOrder))),
      highlights: highlights.length > 0 ? highlights : ['Unlimited mock tests across all exams'],
      updatedAt: serverTimestamp(),
    });
    return planId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `pass_plans/${planId}`);
  }
}

export async function deletePassPlan(planId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'pass_plans', planId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `pass_plans/${planId}`);
  }
}

export async function upsertExam(
  input: Omit<Exam, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<string> {
  const isNew = !input.id;
  const examId = input.id || makeSlugId(input.shortCode || input.name, 'exam');
  try {
    if (isNew) {
      await setDoc(doc(db, 'exams', examId), {
        id: examId,
        name: input.name.trim().slice(0, LIMITS.examNameMax),
        shortCode: input.shortCode.trim().toUpperCase().slice(0, LIMITS.examCodeMax),
        description: input.description.trim().slice(0, LIMITS.examDescMax),
        badgeText: input.badgeText.trim().slice(0, 40),
        coverKey: input.coverKey || 'motif_general',
        isActive: Boolean(input.isActive),
        sortOrder: Math.max(0, Math.min(1000, Math.floor(input.sortOrder))),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'exams', examId), {
        name: input.name.trim().slice(0, LIMITS.examNameMax),
        shortCode: input.shortCode.trim().toUpperCase().slice(0, LIMITS.examCodeMax),
        description: input.description.trim().slice(0, LIMITS.examDescMax),
        badgeText: input.badgeText.trim().slice(0, 40),
        coverKey: input.coverKey || 'motif_general',
        isActive: Boolean(input.isActive),
        sortOrder: Math.max(0, Math.min(1000, Math.floor(input.sortOrder))),
        updatedAt: serverTimestamp(),
      });
    }
    return examId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `exams/${examId}`);
  }
}

export async function deleteExam(examId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'exams', examId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `exams/${examId}`);
  }
}

export async function upsertSubject(
  input: Omit<Subject, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<string> {
  const isNew = !input.id;
  const subjectId = input.id || makeSlugId(`${input.examId}_${input.name}`, 'sub');
  try {
    if (isNew) {
      await setDoc(doc(db, 'subjects', subjectId), {
        id: subjectId,
        examId: input.examId || 'global',
        name: input.name.trim().slice(0, LIMITS.subjectNameMax),
        description: input.description.trim().slice(0, 260),
        sortOrder: Math.max(0, Math.min(1000, Math.floor(input.sortOrder))),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'subjects', subjectId), {
        examId: input.examId || 'global',
        name: input.name.trim().slice(0, LIMITS.subjectNameMax),
        description: input.description.trim().slice(0, 260),
        sortOrder: Math.max(0, Math.min(1000, Math.floor(input.sortOrder))),
        updatedAt: serverTimestamp(),
      });
    }
    return subjectId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `subjects/${subjectId}`);
  }
}

export async function deleteSubject(subjectId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'subjects', subjectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `subjects/${subjectId}`);
  }
}

export interface UpsertTestInput {
  id?: string;
  examId: string;
  subjectId: string;
  title: string;
  description: string;
  testType: TestType;
  sectionLabel: string;
  durationMinutes: number;
  positiveMarks: number;
  negativeMarks: number;
  questionCount?: number;
  isFreeSample: boolean;
  isPublished: boolean;
  benchmarkAvgScore: number;
  benchmarkTopperScore: number;
}

export async function upsertTest(input: UpsertTestInput): Promise<string> {
  const isNew = !input.id;
  const testId = input.id || makeSlugId(input.title, 'test');

  const payload = {
    examId: input.examId,
    subjectId: input.subjectId || '',
    title: input.title.trim().slice(0, LIMITS.testTitleMax),
    description: input.description.trim().slice(0, LIMITS.testDescMax),
    testType: input.testType,
    sectionLabel: input.sectionLabel.trim().slice(0, 80),
    durationMinutes: Math.max(1, Math.min(360, Math.floor(input.durationMinutes))),
    positiveMarks: Math.max(0.25, Math.min(100, Number(input.positiveMarks) || 1)),
    negativeMarks: Math.max(0, Math.min(100, Number(input.negativeMarks) || 0)),
    isFreeSample: Boolean(input.isFreeSample),
    isPublished: Boolean(input.isPublished),
    benchmarkAvgScore: Math.max(0, Math.min(10000, Number(input.benchmarkAvgScore) || 0)),
    benchmarkTopperScore: Math.max(0, Math.min(10000, Number(input.benchmarkTopperScore) || 0)),
  };

  try {
    if (isNew) {
      await setDoc(doc(db, 'tests', testId), {
        id: testId,
        ...payload,
        questionCount: Math.max(0, Math.floor(input.questionCount ?? 0)),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const batch = writeBatch(db);
      batch.update(doc(db, 'tests', testId), {
        ...payload,
        updatedAt: serverTimestamp(),
      });

      // Keep child questions' isFreeSample flag synchronized with test Free/Paid setting
      const existingQs = await getDocs(collection(db, 'tests', testId, 'questions'));
      existingQs.docs.forEach((qDoc) => {
        const qData = qDoc.data() as TestQuestion;
        if (qData.isFreeSample !== payload.isFreeSample || qData.examId !== payload.examId) {
          batch.update(qDoc.ref, {
            isFreeSample: payload.isFreeSample,
            examId: payload.examId,
            subjectId: payload.subjectId,
            updatedAt: serverTimestamp(),
          });
        }
      });

      await batch.commit();
    }
    return testId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tests/${testId}`);
  }
}

export async function duplicateTest(source: MockTest): Promise<string> {
  const newTestId = makeSlugId(`${source.title}_copy`, 'test');
  try {
    const questionsSnap = await getDocs(collection(db, 'tests', source.id, 'questions'));
    const batch = writeBatch(db);

    batch.set(doc(db, 'tests', newTestId), {
      id: newTestId,
      examId: source.examId,
      subjectId: source.subjectId,
      title: `${source.title} (Copy)`.slice(0, LIMITS.testTitleMax),
      description: source.description,
      testType: source.testType,
      sectionLabel: source.sectionLabel,
      durationMinutes: source.durationMinutes,
      positiveMarks: source.positiveMarks,
      negativeMarks: source.negativeMarks,
      questionCount: questionsSnap.size,
      isFreeSample: source.isFreeSample,
      isPublished: false,
      benchmarkAvgScore: source.benchmarkAvgScore,
      benchmarkTopperScore: source.benchmarkTopperScore,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    questionsSnap.docs.forEach((qDoc, idx) => {
      const q = qDoc.data() as TestQuestion;
      const newQId = makeUniqueId('q');
      batch.set(doc(db, 'tests', newTestId, 'questions', newQId), {
        id: newQId,
        testId: newTestId,
        examId: source.examId,
        subjectId: source.subjectId,
        topic: q.topic,
        prompt: q.prompt,
        options: q.options,
        correctIndex: q.correctIndex,
        explanation: q.explanation,
        orderIndex: idx,
        isFreeSample: source.isFreeSample,
        isPublished: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
    return newTestId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tests/${newTestId}`);
  }
}

export async function deleteTestWithQuestions(testId: string): Promise<void> {
  try {
    const qSnap = await getDocs(collection(db, 'tests', testId, 'questions'));
    const batch = writeBatch(db);
    qSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'tests', testId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `tests/${testId}`);
  }
}

export async function bulkUpdateTestPublish(
  testIds: string[],
  isPublished: boolean
): Promise<void> {
  if (testIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    testIds.forEach((id) => {
      batch.update(doc(db, 'tests', id), {
        isPublished,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'tests/bulk');
  }
}

export interface QuestionFormInput {
  topic: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

export async function addQuestionToTest(
  test: MockTest,
  input: QuestionFormInput,
  currentCount: number
): Promise<string> {
  const questionId = makeUniqueId('q');
  const options = input.options.map((o) => o.trim().slice(0, LIMITS.optionMax));
  if (options.some((o) => o.length < 1)) {
    throw new Error('All 4 options are required.');
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'tests', test.id, 'questions', questionId), {
      id: questionId,
      testId: test.id,
      examId: test.examId,
      subjectId: test.subjectId || '',
      topic: input.topic.trim().slice(0, LIMITS.topicMax) || 'General',
      prompt: input.prompt.trim().slice(0, LIMITS.promptMax),
      options,
      correctIndex: Math.max(0, Math.min(3, Math.floor(input.correctIndex))),
      explanation: input.explanation.trim().slice(0, LIMITS.explanationMax),
      orderIndex: Math.max(0, Math.min(1000, Math.floor(currentCount))),
      isFreeSample: test.isFreeSample,
      isPublished: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'tests', test.id), {
      questionCount: Math.min(500, Math.floor(currentCount + 1)),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return questionId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tests/${test.id}/questions/${questionId}`);
  }
}

export async function updateQuestionInTest(
  test: MockTest,
  questionId: string,
  input: QuestionFormInput
): Promise<void> {
  const options = input.options.map((o) => o.trim().slice(0, LIMITS.optionMax));
  try {
    await updateDoc(doc(db, 'tests', test.id, 'questions', questionId), {
      examId: test.examId,
      subjectId: test.subjectId || '',
      topic: input.topic.trim().slice(0, LIMITS.topicMax) || 'General',
      prompt: input.prompt.trim().slice(0, LIMITS.promptMax),
      options,
      correctIndex: Math.max(0, Math.min(3, Math.floor(input.correctIndex))),
      explanation: input.explanation.trim().slice(0, LIMITS.explanationMax),
      isFreeSample: test.isFreeSample,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tests/${test.id}/questions/${questionId}`);
  }
}

export async function deleteQuestionFromTest(
  test: MockTest,
  questionId: string,
  currentCount: number
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'tests', test.id, 'questions', questionId));
    batch.update(doc(db, 'tests', test.id), {
      questionCount: Math.max(0, Math.floor(currentCount - 1)),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `tests/${test.id}/questions/${questionId}`);
  }
}

export interface ParsedCsvQuestionRow {
  testId: string;
  topic: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  rowNumber: number;
  error?: string;
}

export function parseQuestionsCsv(
  csvText: string,
  validTestIds: Set<string>,
  fallbackTestId?: string
): ParsedCsvQuestionRow[] {
  const rows: string[][] = [];
  let current: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i += 1) {
    const ch = csvText[i];
    const next = csvText[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      current.push(field.trim());
      field = '';
    } else if (ch === '\n' || (ch === '\r' && next === '\n')) {
      if (ch === '\r') i += 1;
      current.push(field.trim());
      if (current.some((cell) => cell.length > 0)) {
        rows.push(current);
      }
      current = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || current.length > 0) {
    current.push(field.trim());
    if (current.some((cell) => cell.length > 0)) rows.push(current);
  }

  if (rows.length === 0) return [];

  const firstLower = rows[0].map((c) => c.toLowerCase());
  const startIndex = firstLower.includes('prompt') || firstLower.includes('testid') ? 1 : 0;

  return rows.slice(startIndex).map((cols, idx) => {
    const rowNumber = startIndex + idx + 1;
    const rawTestId = (cols[0] || fallbackTestId || '').trim();
    const topic = (cols[1] || 'General').trim();
    const prompt = (cols[2] || '').trim();
    const optionA = (cols[3] || '').trim();
    const optionB = (cols[4] || '').trim();
    const optionC = (cols[5] || '').trim();
    const optionD = (cols[6] || '').trim();
    const rawCorrect = (cols[7] || '0').trim().toUpperCase();
    const explanation = (cols[8] || '').trim();

    let correctIndex = Number(rawCorrect);
    if (rawCorrect === 'A') correctIndex = 0;
    else if (rawCorrect === 'B') correctIndex = 1;
    else if (rawCorrect === 'C') correctIndex = 2;
    else if (rawCorrect === 'D') correctIndex = 3;

    let error: string | undefined;
    if (!rawTestId || !validTestIds.has(rawTestId)) {
      error = `Unknown testId "${rawTestId || '(blank)'}"`;
    } else if (prompt.length < LIMITS.promptMin) {
      error = 'Prompt must be at least 5 characters';
    } else if (!optionA || !optionB || !optionC || !optionD) {
      error = 'All 4 options (A–D) are required';
    } else if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
      error = 'correctIndex must be 0, 1, 2, or 3 (or A–D)';
    } else if (explanation.length < LIMITS.explanationMin) {
      error = 'Explanation must be at least 5 characters';
    }

    return {
      testId: rawTestId,
      topic: topic.slice(0, LIMITS.topicMax),
      prompt: prompt.slice(0, LIMITS.promptMax),
      options: [
        optionA.slice(0, LIMITS.optionMax),
        optionB.slice(0, LIMITS.optionMax),
        optionC.slice(0, LIMITS.optionMax),
        optionD.slice(0, LIMITS.optionMax),
      ],
      correctIndex: Number.isInteger(correctIndex) ? correctIndex : 0,
      explanation: explanation.slice(0, LIMITS.explanationMax),
      rowNumber,
      error,
    };
  });
}

export async function bulkImportQuestions(
  rows: ParsedCsvQuestionRow[],
  testsById: Map<string, MockTest>
): Promise<number> {
  const validRows = rows.filter((r) => !r.error && testsById.has(r.testId));
  if (validRows.length === 0) return 0;

  const countsByTest = new Map<string, number>();
  for (const r of validRows) {
    if (!countsByTest.has(r.testId)) {
      const snap = await getDocs(collection(db, 'tests', r.testId, 'questions'));
      countsByTest.set(r.testId, snap.size);
    }
  }

  try {
    const batch = writeBatch(db);
    for (const row of validRows) {
      const test = testsById.get(row.testId)!;
      const currentIdx = countsByTest.get(row.testId) ?? test.questionCount;
      const qId = makeUniqueId('q');

      batch.set(doc(db, 'tests', test.id, 'questions', qId), {
        id: qId,
        testId: test.id,
        examId: test.examId,
        subjectId: test.subjectId || '',
        topic: row.topic,
        prompt: row.prompt,
        options: row.options,
        correctIndex: row.correctIndex,
        explanation: row.explanation,
        orderIndex: currentIdx,
        isFreeSample: test.isFreeSample,
        isPublished: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      countsByTest.set(row.testId, currentIdx + 1);
    }

    for (const [testId, newTotal] of countsByTest.entries()) {
      batch.update(doc(db, 'tests', testId), {
        questionCount: Math.min(500, newTotal),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return validRows.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'tests/csv_import');
  }
}

export async function adminGrantOrExtendPass(params: {
  targetUser: UserProfile;
  planName: string;
  planId: string;
  daysToAdd: number;
}): Promise<void> {
  const passId = makeUniqueId('grant');
  const nowMs = Date.now();
  const currentExpiryMs = params.targetUser.validUntil ? params.targetUser.validUntil.toMillis() : 0;
  const baseMs = currentExpiryMs > nowMs ? currentExpiryMs : nowMs;
  const validUntil = Timestamp.fromMillis(
    baseMs + Math.max(1, Math.floor(params.daysToAdd)) * 24 * 60 * 60 * 1000
  );

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'passes', passId), {
      id: passId,
      userId: params.targetUser.uid,
      userEmail: params.targetUser.email.slice(0, 200),
      planId: params.planId.slice(0, 128),
      planName: params.planName.slice(0, 100),
      amountInr: 0,
      durationDays: Math.max(1, Math.floor(params.daysToAdd)),
      paymentProvider: 'admin_grant',
      razorpayOrderId: '',
      razorpayPaymentId: '',
      status: 'active',
      purchasedAt: serverTimestamp(),
      validUntil,
    });

    batch.update(doc(db, 'users', params.targetUser.uid), {
      activePassPlanId: params.planId.slice(0, 128),
      activePassName: params.planName.slice(0, 100),
      validUntil,
      lastPassId: passId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${params.targetUser.uid}`);
  }
}

export async function adminRevokeUserPass(targetUser: UserProfile): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUser.uid), {
      activePassPlanId: '',
      activePassName: '',
      validUntil: null,
      lastPassId: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUser.uid}`);
  }
}
