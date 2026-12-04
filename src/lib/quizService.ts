import type { User } from 'firebase/auth';
import {
  collection,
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
import { STARTER_QUIZZES } from '../data/starterQuizzes';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  MAX_FREE_QUIZZES,
  PASS_PLANS,
  SCHEMA_LIMITS,
  type PassPlanId,
  type PassPurchase,
  type PaymentMethod,
  type QuestionDifficulty,
  type Quiz,
  type QuizAttempt,
  type QuizCategory,
  type QuizDifficulty,
  type QuizQuestion,
  type UserProfile,
} from '../types/quiz';
import { db, handleFirestoreError, OperationType } from './firebase';

function sanitizeId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_\-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 96);
  const id = cleaned.length >= 2 ? cleaned : `${fallbackPrefix}_${Date.now()}`;
  return id.slice(0, SCHEMA_LIMITS.idMaxLength);
}

function createUniqueId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.slice(0, SCHEMA_LIMITS.idMaxLength);
}

export function isBootstrapAdminEmail(email: string | null | undefined): boolean {
  return Boolean(email && email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase());
}

export async function checkIsAdmin(user: User): Promise<boolean> {
  if (!user.emailVerified) return false;
  if (isBootstrapAdminEmail(user.email)) return true;

  const adminPath = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const safeDisplayName = (
    user.displayName?.trim() ||
    user.email?.split('@')[0] ||
    'Learner'
  ).slice(0, SCHEMA_LIMITS.displayNameMaxLength);
  const safePhotoUrl = (user.photoURL || '').slice(0, SCHEMA_LIMITS.photoUrlMaxLength);

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const existing = snap.data() as UserProfile;
      if (existing.displayName !== safeDisplayName || existing.photoUrl !== safePhotoUrl) {
        await updateDoc(userRef, {
          displayName: safeDisplayName,
          photoUrl: safePhotoUrl,
          updatedAt: serverTimestamp(),
        });
      }
      return existing;
    }

    const initialPayload = {
      uid: user.uid,
      email: (user.email || '').slice(0, 200),
      displayName: safeDisplayName,
      photoUrl: safePhotoUrl,
      freeQuizIds: [],
      activePassType: 'none',
      passExpiresAt: null,
      lastPassId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(userRef, initialPayload);
    const createdSnap = await getDoc(userRef);
    return createdSnap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export function subscribeToUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const userPath = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as UserProfile) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, userPath);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeToQuizzes(
  isBootstrapAdmin: boolean,
  onData: (quizzes: Quiz[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const quizzesPath = 'quizzes';
  const q = isBootstrapAdmin
    ? collection(db, 'quizzes')
    : query(collection(db, 'quizzes'), where('isPublished', '==', true));

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => d.data() as Quiz)
        .sort((a, b) => {
          const aTime = a.createdAt?.toMillis?.() ?? 0;
          const bTime = b.createdAt?.toMillis?.() ?? 0;
          return aTime - bTime;
        });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, quizzesPath);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeToUserAttempts(
  uid: string,
  onData: (attempts: QuizAttempt[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const attemptsPath = `users/${uid}/attempts`;
  const q = query(collection(db, 'users', uid, 'attempts'), where('userId', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => d.data() as QuizAttempt)
        .sort((a, b) => (b.completedAt?.toMillis?.() ?? 0) - (a.completedAt?.toMillis?.() ?? 0));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, attemptsPath);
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
  const passesPath = 'passes';
  const q = query(collection(db, 'passes'), where('userId', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => d.data() as PassPurchase)
        .sort((a, b) => (b.purchasedAt?.toMillis?.() ?? 0) - (a.purchasedAt?.toMillis?.() ?? 0));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, passesPath);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function fetchQuizQuestions(
  quizId: string,
  isBootstrapAdmin: boolean
): Promise<QuizQuestion[]> {
  const questionsPath = `quizzes/${quizId}/questions`;
  try {
    const q = isBootstrapAdmin
      ? collection(db, 'quizzes', quizId, 'questions')
      : query(
          collection(db, 'quizzes', quizId, 'questions'),
          where('isPublished', '==', true),
          where('quizId', '==', quizId)
        );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as QuizQuestion)
      .sort((a, b) => a.orderIndex - b.orderIndex);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, questionsPath);
  }
}

export async function claimFreeQuizSlot(
  profile: UserProfile,
  quizId: string
): Promise<void> {
  if (profile.freeQuizIds.includes(quizId)) return;
  if (profile.freeQuizIds.length >= MAX_FREE_QUIZZES) {
    throw new Error('Free quiz allowance exhausted. Please purchase a pass to unlock.');
  }

  const userPath = `users/${profile.uid}`;
  try {
    await updateDoc(doc(db, 'users', profile.uid), {
      freeQuizIds: [...profile.freeQuizIds, quizId],
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function purchasePass(
  profile: UserProfile,
  planId: PassPlanId,
  paymentMethod: PaymentMethod
): Promise<PassPurchase> {
  const plan = PASS_PLANS[planId];
  const passId = createUniqueId('pass');
  const nowMs = Date.now();
  const existingExpiryMs = profile.passExpiresAt ? profile.passExpiresAt.toMillis() : 0;
  const baseMs = existingExpiryMs > nowMs ? existingExpiryMs : nowMs;
  const expiresAt = Timestamp.fromMillis(baseMs + plan.durationDays * 24 * 60 * 60 * 1000);

  const passRef = doc(db, 'passes', passId);
  const userRef = doc(db, 'users', profile.uid);

  const passDoc = {
    id: passId,
    userId: profile.uid,
    planId: plan.id,
    planName: plan.name,
    amountInr: plan.priceInr,
    durationDays: plan.durationDays,
    paymentMethod,
    status: 'active' as const,
    purchasedAt: serverTimestamp(),
    expiresAt,
  };

  try {
    const batch = writeBatch(db);
    batch.set(passRef, passDoc);
    batch.update(userRef, {
      activePassType: plan.id,
      passExpiresAt: expiresAt,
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

export async function recordQuizAttempt(
  uid: string,
  quiz: Quiz,
  score: number,
  totalQuestions: number,
  durationSeconds: number
): Promise<void> {
  const attemptId = createUniqueId('attempt');
  const attemptPath = `users/${uid}/attempts/${attemptId}`;

  const safeTotal = Math.max(1, Math.min(200, Math.floor(totalQuestions)));
  const safeScore = Math.max(0, Math.min(safeTotal, Math.floor(score)));
  const safeDuration = Math.max(0, Math.min(14400, Math.floor(durationSeconds)));

  try {
    await setDoc(doc(db, 'users', uid, 'attempts', attemptId), {
      id: attemptId,
      userId: uid,
      quizId: quiz.id,
      quizTitle: quiz.title.slice(0, SCHEMA_LIMITS.quizTitleMax),
      category: quiz.category.slice(0, 40),
      score: safeScore,
      totalQuestions: safeTotal,
      durationSeconds: safeDuration,
      status: 'completed',
      completedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, attemptPath);
  }
}

export async function seedStarterQuizzes(adminUid: string): Promise<number> {
  let seededCount = 0;
  try {
    for (const seed of STARTER_QUIZZES) {
      const quizRef = doc(db, 'quizzes', seed.id);
      const existing = await getDoc(quizRef);
      if (existing.exists()) continue;

      const batch = writeBatch(db);
      batch.set(quizRef, {
        id: seed.id,
        title: seed.title.slice(0, SCHEMA_LIMITS.quizTitleMax),
        description: seed.description.slice(0, SCHEMA_LIMITS.quizDescMax),
        category: seed.category,
        difficulty: seed.difficulty,
        durationMinutes: Math.floor(seed.durationMinutes),
        questionCount: seed.questions.length,
        coverKey: seed.coverKey,
        isPublished: true,
        createdBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      seed.questions.forEach((q, idx) => {
        const qRef = doc(db, 'quizzes', seed.id, 'questions', q.id);
        batch.set(qRef, {
          id: q.id,
          quizId: seed.id,
          prompt: q.prompt.slice(0, SCHEMA_LIMITS.questionPromptMax),
          options: q.options.map((opt) => opt.slice(0, SCHEMA_LIMITS.optionMax)),
          correctIndex: Math.floor(q.correctIndex),
          explanation: q.explanation.slice(0, SCHEMA_LIMITS.explanationMax),
          difficulty: q.difficulty,
          orderIndex: idx,
          isPublished: true,
          createdBy: adminUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      await batch.commit();
      seededCount += 1;
    }
    return seededCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'quizzes');
  }
}

export interface CreateQuizInput {
  title: string;
  description: string;
  category: QuizCategory;
  difficulty: QuizDifficulty;
  durationMinutes: number;
  coverKey: string;
  isPublished: boolean;
}

export async function createQuiz(adminUid: string, input: CreateQuizInput): Promise<string> {
  const quizId = sanitizeId(`${input.title}_${Date.now().toString(36)}`, 'quiz');
  const quizPath = `quizzes/${quizId}`;

  const title = input.title.trim().slice(0, SCHEMA_LIMITS.quizTitleMax);
  const description = input.description.trim().slice(0, SCHEMA_LIMITS.quizDescMax);
  if (title.length < SCHEMA_LIMITS.quizTitleMin) {
    throw new Error('Quiz title must be at least 3 characters.');
  }
  if (description.length < SCHEMA_LIMITS.quizDescMin) {
    throw new Error('Quiz description must be at least 10 characters.');
  }

  try {
    await setDoc(doc(db, 'quizzes', quizId), {
      id: quizId,
      title,
      description,
      category: input.category,
      difficulty: input.difficulty,
      durationMinutes: Math.max(1, Math.min(120, Math.floor(input.durationMinutes))),
      questionCount: 0,
      coverKey: input.coverKey.slice(0, 100) || 'motif_general',
      isPublished: input.isPublished,
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return quizId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, quizPath);
  }
}

export async function toggleQuizPublished(quiz: Quiz): Promise<void> {
  const quizPath = `quizzes/${quiz.id}`;
  try {
    await updateDoc(doc(db, 'quizzes', quiz.id), {
      isPublished: !quiz.isPublished,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, quizPath);
  }
}

export interface QuestionInput {
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  difficulty: QuestionDifficulty;
}

export async function addQuestionToQuiz(
  adminUid: string,
  quiz: Quiz,
  input: QuestionInput,
  currentQuestionCount: number
): Promise<string> {
  const questionId = createUniqueId('q');
  const questionPath = `quizzes/${quiz.id}/questions/${questionId}`;

  const prompt = input.prompt.trim().slice(0, SCHEMA_LIMITS.questionPromptMax);
  const explanation = input.explanation.trim().slice(0, SCHEMA_LIMITS.explanationMax);
  const options = input.options.map((opt) => opt.trim().slice(0, SCHEMA_LIMITS.optionMax));

  if (prompt.length < SCHEMA_LIMITS.questionPromptMin) {
    throw new Error('Question prompt must be at least 5 characters.');
  }
  if (options.some((o) => o.length < SCHEMA_LIMITS.optionMin)) {
    throw new Error('All 4 answer options are required.');
  }
  if (explanation.length < SCHEMA_LIMITS.explanationMin) {
    throw new Error('Please provide a brief explanation (at least 5 characters).');
  }

  try {
    const batch = writeBatch(db);
    const qRef = doc(db, 'quizzes', quiz.id, 'questions', questionId);
    const quizRef = doc(db, 'quizzes', quiz.id);

    batch.set(qRef, {
      id: questionId,
      quizId: quiz.id,
      prompt,
      options,
      correctIndex: Math.max(0, Math.min(3, Math.floor(input.correctIndex))),
      explanation,
      difficulty: input.difficulty,
      orderIndex: Math.max(0, Math.min(500, Math.floor(currentQuestionCount))),
      isPublished: true,
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(quizRef, {
      questionCount: Math.min(200, Math.floor(currentQuestionCount + 1)),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return questionId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, questionPath);
  }
}

export async function updateQuestionInQuiz(
  quizId: string,
  questionId: string,
  input: QuestionInput
): Promise<void> {
  const questionPath = `quizzes/${quizId}/questions/${questionId}`;
  const prompt = input.prompt.trim().slice(0, SCHEMA_LIMITS.questionPromptMax);
  const explanation = input.explanation.trim().slice(0, SCHEMA_LIMITS.explanationMax);
  const options = input.options.map((opt) => opt.trim().slice(0, SCHEMA_LIMITS.optionMax));

  if (prompt.length < SCHEMA_LIMITS.questionPromptMin) {
    throw new Error('Question prompt must be at least 5 characters.');
  }
  if (options.some((o) => o.length < SCHEMA_LIMITS.optionMin)) {
    throw new Error('All 4 answer options are required.');
  }
  if (explanation.length < SCHEMA_LIMITS.explanationMin) {
    throw new Error('Please provide a brief explanation (at least 5 characters).');
  }

  try {
    await updateDoc(doc(db, 'quizzes', quizId, 'questions', questionId), {
      prompt,
      options,
      correctIndex: Math.max(0, Math.min(3, Math.floor(input.correctIndex))),
      explanation,
      difficulty: input.difficulty,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, questionPath);
  }
}

export async function deleteQuestionFromQuiz(
  quiz: Quiz,
  questionId: string,
  currentQuestionCount: number
): Promise<void> {
  const questionPath = `quizzes/${quiz.id}/questions/${questionId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'quizzes', quiz.id, 'questions', questionId));
    batch.update(doc(db, 'quizzes', quiz.id), {
      questionCount: Math.max(0, Math.floor(currentQuestionCount - 1)),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, questionPath);
  }
}
