import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  CHALLENGE_FORMATS,
  getTierForRating,
  RESERVED_USERNAMES,
  USERNAME_REGEX,
  type ChallengeFormat,
  type ChallengeMode,
  type ChallengeParticipantResult,
  type ChallengeSubject,
  type CompetitionChallenge,
  type MockTest,
  type OfficialAdminIdentity,
  type PublicCompetitiveProfile,
  type PublicCompetitiveStats,
  type TestAttempt,
  type UpscTreeNode,
  type UserProfile,
} from '../types/platform';

export const COMPETITIVE_TARGET_EXAMS = [
  'UPSC CSE 2027',
  'UPSC CSE 2026',
  'Bank Exam (SBI / IBPS)',
  'SSC CGL / CHSL',
  'CAPF AC',
  'State PSC',
  'Railways & Insurance',
  'Defence (CDS / NDA)',
] as const;

export const FOUNDER_EMAIL = 'scorevault47@gmail.com';
export const FOUNDER_USERNAME = 'scorevault';

export function isFounderEmail(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase() === FOUNDER_EMAIL);
}

export function getEffectiveUsername(
  u?: { email?: string | null; usernameLower?: string | null; username?: string | null } | null
): string {
  if (!u) return '';
  if (isFounderEmail(u.email)) return FOUNDER_USERNAME;
  const raw = u.usernameLower || u.username || '';
  return raw ? normalizeUsernameInput(raw) : '';
}

export function normalizeUsernameInput(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 20);
}

export function validateUsername(
  raw: string,
  options?: { allowFounderHandle?: boolean }
): { valid: boolean; normalized: string; error?: string } {
  const normalized = normalizeUsernameInput(raw);
  if (normalized.length < 3) {
    return { valid: false, normalized, error: 'Handle must be at least 3 characters.' };
  }
  if (normalized.length > 20) {
    return { valid: false, normalized, error: 'Handle must be 20 characters or fewer.' };
  }
  if (!USERNAME_REGEX.test(normalized)) {
    return { valid: false, normalized, error: 'Use only lowercase letters, numbers, and underscores.' };
  }
  if (
    (RESERVED_USERNAMES as readonly string[]).includes(normalized) &&
    !(options?.allowFounderHandle && normalized === FOUNDER_USERNAME)
  ) {
    return { valid: false, normalized, error: `@${normalized} is a reserved handle.` };
  }
  return { valid: true, normalized };
}

export function getAvatarInitials(displayName: string): string {
  const parts = (displayName || 'SV')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'SV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function generateUsernameSuggestions(displayName: string, seed = 0): string[] {
  const cleaned = (displayName || 'aspirant')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim();
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  const first = (tokens[0] || 'aspirant').slice(0, 10);
  const second = (tokens[1] || '').slice(0, 8);
  const suffixNum = String(((seed * 17 + 27) % 89) + 10);

  const candidates = [
    second ? `${first}_${second}` : `${first}_ias`,
    `${first}_${suffixNum}`,
    second ? `${first}${second.slice(0, 3)}_rank` : `${first}_scholar`,
    `${first}_prep${suffixNum}`,
  ]
    .map((c) => normalizeUsernameInput(c))
    .map((c) => (c.length < 3 ? `${c}_sv` : c))
    .filter((c) => validateUsername(c).valid);

  return Array.from(new Set(candidates)).slice(0, 3);
}

function inferSubjectLabelFromAttempt(attempt: TestAttempt): string {
  const text = `${attempt.testTitle || ''} ${attempt.examName || ''}`.toLowerCase();
  if (/polity|constitution|parliament|governance/.test(text)) return 'Polity';
  if (/econom|rbi|budget|fiscal|banking|finance/.test(text)) return 'Economy';
  if (/histor|ancient|medieval|modern|culture|freedom/.test(text)) return 'History';
  if (/geograph|climate|monsoon|river|map/.test(text)) return 'Geography';
  if (/environ|ecolog|biodivers|climate/.test(text)) return 'Environment';
  if (/sci|tech|space|isro|biotech/.test(text)) return 'Sci-Tech';
  if (/csat|quant|reason|aptitude|english|math/.test(text)) return 'CSAT';
  return 'Full GS';
}

export function computeStatsFromAttempts(
  attempts: TestAttempt[],
  existing?: Partial<PublicCompetitiveStats>
): PublicCompetitiveStats {
  const completed = attempts.filter(
    (a) => a.status === 'completed' || a.status === 'submitted'
  );
  const sortedByRecent = [...completed].sort((a, b) => {
    const am = a.completedAt?.toMillis?.() ?? 0;
    const bm = b.completedAt?.toMillis?.() ?? 0;
    return bm - am;
  });

  const totalMocks = completed.length;
  const avgMarks =
    totalMocks > 0
      ? Number((completed.reduce((sum, a) => sum + (a.score || 0), 0) / totalMocks).toFixed(1))
      : existing?.avgMarks ?? 0;
  const bestMarks =
    totalMocks > 0
      ? Number(Math.max(...completed.map((a) => a.score || 0)).toFixed(1))
      : existing?.bestMarks ?? 0;
  const overallAccuracy =
    totalMocks > 0
      ? Number(
          (completed.reduce((sum, a) => sum + (a.accuracyPct || 0), 0) / totalMocks).toFixed(1)
        )
      : existing?.overallAccuracy ?? 0;

  const subjectBuckets = new Map<string, { accSum: number; count: number }>();
  for (const a of completed) {
    const subj = inferSubjectLabelFromAttempt(a);
    const prev = subjectBuckets.get(subj) || { accSum: 0, count: 0 };
    subjectBuckets.set(subj, { accSum: prev.accSum + (a.accuracyPct || 0), count: prev.count + 1 });
  }

  let strongSubject = existing?.strongSubject || 'Full GS';
  let weakSubject = existing?.weakSubject || 'CSAT';
  if (subjectBuckets.size > 0) {
    const ranked = Array.from(subjectBuckets.entries())
      .map(([subj, b]) => ({ subj, avg: b.accSum / b.count }))
      .sort((a, b) => b.avg - a.avg);
    strongSubject = ranked[0].subj;
    weakSubject = ranked.length > 1 ? ranked[ranked.length - 1].subj : 'CSAT';
  }

  const recentScores = sortedByRecent
    .slice(0, 5)
    .reverse()
    .map((a) => Number((a.score || 0).toFixed(1)));

  // Compute day streak from completedAt timestamps
  const dayKeys = Array.from(
    new Set(
      sortedByRecent
        .map((a) => a.completedAt?.toDate?.())
        .filter((d): d is Date => Boolean(d))
        .map((d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`)
    )
  );
  const currentStreak = Math.max(existing?.currentStreak ?? 0, Math.min(dayKeys.length, 365));

  const duelsPlayed = Math.max(0, Math.round(existing?.duelsPlayed ?? 0));
  const duelsWon = Math.min(duelsPlayed, Math.max(0, Math.round(existing?.duelsWon ?? 0)));

  return {
    totalMocks,
    avgMarks,
    bestMarks,
    overallAccuracy: Math.max(0, Math.min(100, overallAccuracy)),
    duelsPlayed,
    duelsWon,
    currentStreak,
    strongSubject: strongSubject.slice(0, 60),
    weakSubject: weakSubject.slice(0, 60),
    recentScores,
  };
}

export async function checkUsernameAvailability(
  rawUsername: string
): Promise<{ available: boolean; normalized: string; reason?: string }> {
  const validation = validateUsername(rawUsername);
  if (!validation.valid) {
    return { available: false, normalized: validation.normalized, reason: validation.error };
  }
  const path = `usernames/${validation.normalized}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', validation.normalized));
    if (snap.exists()) {
      return {
        available: false,
        normalized: validation.normalized,
        reason: `@${validation.normalized} is already taken.`,
      };
    }
    return { available: true, normalized: validation.normalized };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function claimOrChangeUsername(params: {
  uid: string;
  oldUsernameLower?: string;
  newUsername: string;
  displayName: string;
  targetExam?: string;
  attempts?: TestAttempt[];
  isPublic?: boolean;
  allowChallenges?: boolean;
  allowFounderMigration?: boolean;
  adminIdentity?: OfficialAdminIdentity | null;
}): Promise<PublicCompetitiveProfile> {
  const allowFounder = Boolean(params.allowFounderMigration);
  const validation = validateUsername(params.newUsername, { allowFounderHandle: allowFounder });
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid username.');
  }
  const nextLower = validation.normalized;
  const prevLower = params.oldUsernameLower ? normalizeUsernameInput(params.oldUsernameLower) : '';

  if (prevLower && prevLower !== nextLower && !allowFounder) {
    throw new Error('Your @username is permanently locked once registered and cannot be edited.');
  }

  const newUsernameRef = doc(db, 'usernames', nextLower);
  const newPublicRef = doc(db, 'public_profiles', nextLower);
  const userRef = doc(db, 'users', params.uid);

  const safeDisplayName = (params.displayName || 'Aspirant').trim().slice(0, 100) || 'Aspirant';
  const officialAdmin = params.adminIdentity?.isOfficialAdmin ? params.adminIdentity : null;
  const safeTargetExam = officialAdmin
    ? (officialAdmin.adminRoleTitle || 'Official Platform Staff').trim().slice(0, 80)
    : (params.targetExam || 'UPSC CSE 2027').trim().slice(0, 80) || 'UPSC CSE 2027';

  try {
    const created = await runTransaction(db, async (tx) => {
      const targetClaimSnap = await tx.get(newUsernameRef);
      if (targetClaimSnap.exists() && targetClaimSnap.data()?.uid !== params.uid) {
        throw new Error(`@${nextLower} was just claimed by another aspirant. Try a different handle.`);
      }

      let existingPublicData: Partial<PublicCompetitiveProfile> | null = null;
      if (prevLower && prevLower !== nextLower) {
        const oldPublicRef = doc(db, 'public_profiles', prevLower);
        const oldPublicSnap = await tx.get(oldPublicRef);
        if (oldPublicSnap.exists()) {
          existingPublicData = oldPublicSnap.data() as PublicCompetitiveProfile;
        }
      } else if (prevLower === nextLower) {
        const samePublicSnap = await tx.get(newPublicRef);
        if (samePublicSnap.exists()) {
          existingPublicData = samePublicSnap.data() as PublicCompetitiveProfile;
        }
      }

      const rating = officialAdmin
        ? 1000
        : typeof existingPublicData?.rating === 'number'
        ? Math.max(400, Math.min(4000, Math.round(existingPublicData.rating)))
        : 1000;
      const tier = getTierForRating(rating);
      const stats: PublicCompetitiveStats = officialAdmin
        ? {
            totalMocks: 0,
            avgMarks: 0,
            bestMarks: 0,
            overallAccuracy: 0,
            duelsPlayed: 0,
            duelsWon: 0,
            currentStreak: 0,
            strongSubject: '',
            weakSubject: '',
            recentScores: [],
          }
        : computeStatsFromAttempts(params.attempts || [], existingPublicData?.stats);

      const publicDisplayName = officialAdmin
        ? (officialAdmin.isPrimaryFounder
            ? 'Ultimate Owner'
            : officialAdmin.adminRoleTitle || 'Official Admin'
          ).slice(0, 100)
        : safeDisplayName;

      const publicPayload: Omit<PublicCompetitiveProfile, 'updatedAt'> & {
        updatedAt: ReturnType<typeof serverTimestamp>;
      } = {
        uid: params.uid,
        username: nextLower,
        usernameLower: nextLower,
        displayName: publicDisplayName,
        avatarInitials: getAvatarInitials(publicDisplayName),
        targetExam: safeTargetExam,
        isPublic: params.isPublic ?? existingPublicData?.isPublic ?? true,
        allowChallenges: officialAdmin
          ? false
          : params.allowChallenges ?? existingPublicData?.allowChallenges ?? true,
        rating,
        tier,
        stats,
        ...(officialAdmin
          ? {
              isOfficialAdmin: true,
              adminTierLevel: officialAdmin.adminTierLevel,
              isPrimaryFounder: officialAdmin.isPrimaryFounder,
              adminRoleTitle: officialAdmin.adminRoleTitle.slice(0, 80),
            }
          : {}),
        updatedAt: serverTimestamp(),
      };

      // If renaming, atomically free old handle and old public profile
      if (prevLower && prevLower !== nextLower) {
        tx.delete(doc(db, 'usernames', prevLower));
        tx.delete(doc(db, 'public_profiles', prevLower));
      }

      if (!targetClaimSnap.exists()) {
        tx.set(newUsernameRef, {
          uid: params.uid,
          username: nextLower,
          createdAt: serverTimestamp(),
        });
      }

      tx.set(newPublicRef, publicPayload);

      tx.update(userRef, {
        username: nextLower,
        usernameLower: nextLower,
        updatedAt: serverTimestamp(),
      });

      return {
        ...publicPayload,
        updatedAt: Timestamp.now(),
      } as PublicCompetitiveProfile;
    });

    return created;
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('was just claimed') || err.message.includes('permanently locked'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `usernames/${nextLower}`);
  }
}

export async function ensureFounderScorevaultUsername(params: {
  uid: string;
  email?: string | null;
  displayName: string;
  oldUsernameLower?: string;
  attempts?: TestAttempt[];
}): Promise<PublicCompetitiveProfile | null> {
  if (!isFounderEmail(params.email)) return null;
  return claimOrChangeUsername({
    uid: params.uid,
    oldUsernameLower: params.oldUsernameLower,
    newUsername: FOUNDER_USERNAME,
    displayName: 'Ultimate Owner',
    targetExam: 'Ultimate Owner',
    attempts: [],
    isPublic: true,
    allowChallenges: false,
    allowFounderMigration: true,
    adminIdentity: {
      isOfficialAdmin: true,
      adminTierLevel: 0,
      isPrimaryFounder: true,
      adminRoleTitle: 'Ultimate Owner',
    },
  });
}

export async function fetchPublicProfileByUsername(
  usernameLower: string
): Promise<PublicCompetitiveProfile | null> {
  const clean = normalizeUsernameInput(usernameLower);
  if (!clean) return null;
  const path = `public_profiles/${clean}`;
  try {
    const snap = await getDoc(doc(db, 'public_profiles', clean));
    if (!snap.exists()) return null;
    return snap.data() as PublicCompetitiveProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function syncPublicCompetitiveProfile(params: {
  profile: UserProfile;
  attempts: TestAttempt[];
  targetExamLabel?: string;
  isPublic?: boolean;
  allowChallenges?: boolean;
  adminIdentity?: OfficialAdminIdentity | null;
}): Promise<PublicCompetitiveProfile | null> {
  const handle = params.profile.usernameLower
    ? normalizeUsernameInput(params.profile.usernameLower)
    : '';
  if (!handle) return null;

  const ref = doc(db, 'public_profiles', handle);
  try {
    const snap = await getDoc(ref);
    const existing = snap.exists() ? (snap.data() as PublicCompetitiveProfile) : null;
    const officialAdmin = params.adminIdentity?.isOfficialAdmin ? params.adminIdentity : null;
    const rating = officialAdmin
      ? 1000
      : typeof existing?.rating === 'number'
      ? Math.max(400, Math.min(4000, Math.round(existing.rating)))
      : 1000;
    const displayName = officialAdmin
      ? (officialAdmin.isPrimaryFounder
          ? 'Ultimate Owner'
          : officialAdmin.adminRoleTitle || 'Official Admin'
        )
          .trim()
          .slice(0, 100)
      : (params.profile.displayName || existing?.displayName || 'Aspirant').trim().slice(0, 100) ||
        'Aspirant';
    const targetExam = officialAdmin
      ? (officialAdmin.isPrimaryFounder
          ? 'Ultimate Owner'
          : officialAdmin.adminRoleTitle || 'Official Admin'
        )
          .trim()
          .slice(0, 80)
      : (params.targetExamLabel || existing?.targetExam || 'UPSC CSE 2027').trim().slice(0, 80) ||
        'UPSC CSE 2027';

    const stats: PublicCompetitiveStats = officialAdmin
      ? {
          totalMocks: 0,
          avgMarks: 0,
          bestMarks: 0,
          overallAccuracy: 0,
          duelsPlayed: 0,
          duelsWon: 0,
          currentStreak: 0,
          strongSubject: '',
          weakSubject: '',
          recentScores: [],
        }
      : computeStatsFromAttempts(params.attempts, existing?.stats);

    const payload = {
      uid: params.profile.uid,
      username: handle,
      usernameLower: handle,
      displayName,
      avatarInitials: getAvatarInitials(displayName),
      targetExam,
      isPublic: params.isPublic ?? existing?.isPublic ?? true,
      allowChallenges: officialAdmin
        ? false
        : params.allowChallenges ?? existing?.allowChallenges ?? true,
      rating,
      tier: getTierForRating(rating),
      stats,
      ...(officialAdmin
        ? {
            isOfficialAdmin: true,
            adminTierLevel: officialAdmin.adminTierLevel,
            isPrimaryFounder: officialAdmin.isPrimaryFounder,
            adminRoleTitle: officialAdmin.adminRoleTitle.slice(0, 80),
          }
        : {}),
      updatedAt: serverTimestamp(),
    };

    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, payload);
    }

    return {
      ...payload,
      updatedAt: Timestamp.now(),
    } as PublicCompetitiveProfile;
  } catch (err) {
    console.warn('Public competitive profile sync skipped:', err);
    return null;
  }
}

export async function searchPublicProfilesByPrefix(
  rawQuery: string
): Promise<PublicCompetitiveProfile[]> {
  const q = normalizeUsernameInput(rawQuery);
  if (!q) return [];
  const path = 'public_profiles';
  try {
    const snap = await getDocs(
      query(
        collection(db, 'public_profiles'),
        where('usernameLower', '>=', q),
        where('usernameLower', '<=', `${q}\uf8ff`),
        limit(8)
      )
    );
    return snap.docs
      .map((d) => d.data() as PublicCompetitiveProfile)
      .filter((p) => p.isPublic !== false);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchSuggestedRivalsNearRating(
  myRating: number,
  myUid?: string
): Promise<PublicCompetitiveProfile[]> {
  const path = 'public_profiles';
  const minRating = Math.max(400, Math.round(myRating - 150));
  const maxRating = Math.min(4000, Math.round(myRating + 150));
  try {
    const snap = await getDocs(
      query(
        collection(db, 'public_profiles'),
        where('rating', '>=', minRating),
        where('rating', '<=', maxRating),
        limit(16)
      )
    );
    return snap.docs
      .map((d) => d.data() as PublicCompetitiveProfile)
      .filter(
        (p) =>
          p.isPublic !== false &&
          p.uid !== myUid &&
          !p.isOfficialAdmin &&
          p.usernameLower !== FOUNDER_USERNAME
      )
      .sort((a, b) => Math.abs(a.rating - myRating) - Math.abs(b.rating - myRating))
      .slice(0, 4);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchTopCompetitiveProfiles(): Promise<PublicCompetitiveProfile[]> {
  const path = 'public_profiles';
  try {
    const snap = await getDocs(
      query(collection(db, 'public_profiles'), orderBy('rating', 'desc'), limit(20))
    );
    return snap.docs
      .map((d) => d.data() as PublicCompetitiveProfile)
      .filter(
        (p) =>
          p.isPublic !== false &&
          !p.isOfficialAdmin &&
          p.usernameLower !== FOUNDER_USERNAME
      )
      .slice(0, 10);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export function subscribeToMyChallenges(
  uid: string,
  onData: (challenges: CompetitionChallenge[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'challenges'),
    where('participantUids', 'array-contains', uid),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ ...(d.data() as CompetitionChallenge), id: d.id }))
        .sort((a, b) => {
          const am = a.updatedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0;
          const bm = b.updatedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0;
          return bm - am;
        });
      onData(items);
    },
    (err) => {
      console.warn('Challenges listener paused:', err);
      onData([]);
    }
  );
}

export function subscribeToChallengeById(
  challengeId: string,
  onData: (challenge: CompetitionChallenge | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'challenges', challengeId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData({ ...(snap.data() as CompetitionChallenge), id: snap.id });
    },
    (err) => {
      console.warn('Challenge detail listener paused:', err);
      onData(null);
    }
  );
}

export async function fetchChallengeById(challengeId: string): Promise<CompetitionChallenge | null> {
  const cleanId = challengeId.trim();
  if (!cleanId) return null;
  const path = `challenges/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'challenges', cleanId));
    if (!snap.exists()) return null;
    return { ...(snap.data() as CompetitionChallenge), id: snap.id };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

function generateChallengeId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `chal_${Date.now().toString(36)}_${suffix.toLowerCase()}`;
}

function generateInviteCode(challengeId: string): string {
  const tail = challengeId.split('_').pop() || 'SV2027';
  return `SV-${tail.toUpperCase().slice(0, 6)}`;
}

function pickBestTestForChallenge(
  subject: ChallengeSubject,
  tests: MockTest[],
  upscNodes: UpscTreeNode[]
): { testId: string; testTitle: string; markingPositive: number; markingNegative: number } {
  const keyword = subject.toLowerCase();

  // 1. Check UPSC tree published tests with real questions
  const upscTests = upscNodes.filter(
    (n) =>
      n.nodeType === 'test' &&
      n.isPublished !== false &&
      Array.isArray(n.questions) &&
      n.questions.length > 0
  );
  const matchingUpsc = upscTests.find((n) =>
    `${n.title} ${n.sectionTag || ''} ${n.description || ''}`.toLowerCase().includes(keyword)
  );
  if (matchingUpsc) {
    return {
      testId: matchingUpsc.id,
      testTitle: matchingUpsc.title,
      markingPositive: matchingUpsc.marksPerCorrect ?? 2,
      markingNegative: matchingUpsc.negativeMarks ?? 0.66,
    };
  }

  // 2. Check legacy MockTests
  const publishedTests = tests.filter((t) => t.isPublished !== false);
  const matchingLegacy = publishedTests.find((t) =>
    `${t.title} ${t.sectionLabel} ${t.topicLabel || ''}`.toLowerCase().includes(keyword)
  );
  if (matchingLegacy) {
    return {
      testId: matchingLegacy.id,
      testTitle: matchingLegacy.title,
      markingPositive: matchingLegacy.positiveMarks || 2,
      markingNegative: matchingLegacy.negativeMarks ?? 0.66,
    };
  }

  if (upscTests[0]) {
    return {
      testId: upscTests[0].id,
      testTitle: upscTests[0].title,
      markingPositive: upscTests[0].marksPerCorrect ?? 2,
      markingNegative: upscTests[0].negativeMarks ?? 0.66,
    };
  }

  if (publishedTests[0]) {
    return {
      testId: publishedTests[0].id,
      testTitle: publishedTests[0].title,
      markingPositive: publishedTests[0].positiveMarks || 2,
      markingNegative: publishedTests[0].negativeMarks ?? 0.66,
    };
  }

  return {
    testId: `arena_${subject.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
    testTitle: `${subject} Competitive Duel Set`,
    markingPositive: 2,
    markingNegative: 0.66,
  };
}

export async function createCompetitionChallenge(params: {
  challengerProfile: PublicCompetitiveProfile;
  opponentProfile: PublicCompetitiveProfile;
  format: ChallengeFormat;
  subject: ChallengeSubject;
  mode: ChallengeMode;
  allowInviteJoin?: boolean;
  tests: MockTest[];
  upscNodes: UpscTreeNode[];
}): Promise<CompetitionChallenge> {
  const formatMeta = CHALLENGE_FORMATS[params.format];
  const challengeId = generateChallengeId();
  const inviteCode = generateInviteCode(challengeId);
  const picked = pickBestTestForChallenge(params.subject, params.tests, params.upscNodes);

  const expiresAt =
    params.mode === 'async_24h'
      ? Timestamp.fromMillis(Date.now() + 24 * 60 * 60 * 1000)
      : Timestamp.fromMillis(Date.now() + 4 * 60 * 60 * 1000);

  const payload = {
    id: challengeId,
    inviteCode,
    challengerUid: params.challengerProfile.uid,
    challengerUsername: params.challengerProfile.usernameLower,
    challengerName: params.challengerProfile.displayName,
    opponentUid: params.opponentProfile.uid,
    opponentUsername: params.opponentProfile.usernameLower,
    opponentName: params.opponentProfile.displayName,
    participantUids: [params.challengerProfile.uid, params.opponentProfile.uid],
    readyUids: [],
    allowInviteJoin: Boolean(params.allowInviteJoin),
    format: params.format,
    questionCount: formatMeta.questionCount,
    durationMinutes: formatMeta.durationMinutes,
    subject: params.subject,
    mode: params.mode,
    status: 'pending' as const,
    testId: picked.testId,
    testTitle: `${params.subject} · ${picked.testTitle}`.slice(0, 155),
    markingPositive: picked.markingPositive,
    markingNegative: picked.markingNegative,
    results: {},
    expiresAt,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'challenges', challengeId), payload);
    return {
      ...payload,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    } as CompetitionChallenge;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `challenges/${challengeId}`);
  }
}

export async function acceptChallenge(challengeId: string): Promise<void> {
  const path = `challenges/${challengeId}`;
  try {
    await updateDoc(doc(db, 'challenges', challengeId), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function declineChallenge(challengeId: string): Promise<void> {
  const path = `challenges/${challengeId}`;
  try {
    await updateDoc(doc(db, 'challenges', challengeId), {
      status: 'declined',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function markLiveReady(challenge: CompetitionChallenge, uid: string): Promise<void> {
  const path = `challenges/${challenge.id}`;
  const currentReady = Array.isArray(challenge.readyUids) ? challenge.readyUids : [];
  const nextReady = Array.from(new Set([...currentReady, uid]));
  const bothReady =
    nextReady.includes(challenge.challengerUid) && nextReady.includes(challenge.opponentUid);

  try {
    await updateDoc(doc(db, 'challenges', challenge.id), {
      readyUids: nextReady,
      status: bothReady ? 'in_progress' : challenge.status === 'pending' ? 'accepted' : challenge.status,
      ...(bothReady ? { startedAt: serverTimestamp() } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function joinChallengeByInvite(
  challenge: CompetitionChallenge,
  uid: string
): Promise<void> {
  if (challenge.participantUids.includes(uid)) return;
  if (!challenge.allowInviteJoin) {
    throw new Error('This is a private 1v1 challenge.');
  }
  if (challenge.participantUids.length >= 10) {
    throw new Error('This competition lobby is already full (10/10 players).');
  }
  const path = `challenges/${challenge.id}`;
  try {
    await updateDoc(doc(db, 'challenges', challenge.id), {
      participantUids: [...challenge.participantUids, uid],
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function compareParticipantResults(
  a: ChallengeParticipantResult,
  b: ChallengeParticipantResult
): number {
  // Higher net marks wins
  if (Math.abs(a.netMarks - b.netMarks) > 0.001) {
    return b.netMarks - a.netMarks;
  }
  // Tie-breaker 1: higher accuracy %
  if (Math.abs(a.accuracyPct - b.accuracyPct) > 0.01) {
    return b.accuracyPct - a.accuracyPct;
  }
  // Tie-breaker 2: faster time taken
  return a.timeTakenSeconds - b.timeTakenSeconds;
}

export function computeEloUpdate(
  ratingA: number,
  ratingB: number,
  scoreA: 1 | 0.5 | 0
): { newRatingA: number; newRatingB: number; delta: number } {
  const K = 32;
  const expectedA = 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
  const rawDeltaA = Math.round(K * (scoreA - expectedA));
  const clampedDeltaA = Math.max(-64, Math.min(64, rawDeltaA));
  const newRatingA = Math.max(400, Math.min(4000, ratingA + clampedDeltaA));
  const newRatingB = Math.max(400, Math.min(4000, ratingB - clampedDeltaA));
  return {
    newRatingA,
    newRatingB,
    delta: Math.abs(clampedDeltaA),
  };
}

export async function submitChallengeResult(params: {
  challenge: CompetitionChallenge;
  playerResult: ChallengeParticipantResult;
}): Promise<{
  completed: boolean;
  winnerUid?: string;
  ratingDelta?: number;
}> {
  const { challenge, playerResult } = params;
  const challengeRef = doc(db, 'challenges', challenge.id);

  // Re-fetch latest challenge to avoid overwriting opponent's freshly submitted result
  const latestSnap = await getDoc(challengeRef);
  const latest: CompetitionChallenge = latestSnap.exists()
    ? ({ ...(latestSnap.data() as CompetitionChallenge), id: latestSnap.id })
    : challenge;

  const mergedResults: Record<string, ChallengeParticipantResult> = {
    ...(latest.results || {}),
    [playerResult.uid]: playerResult,
  };

  const challengerRes = mergedResults[latest.challengerUid];
  const opponentRes = mergedResults[latest.opponentUid];
  const bothCoreFinished = Boolean(challengerRes && opponentRes);

  if (!bothCoreFinished) {
    await updateDoc(challengeRef, {
      results: mergedResults,
      status: 'in_progress',
      updatedAt: serverTimestamp(),
    });
    return { completed: false };
  }

  // Decide winner: net marks -> accuracy -> fastest time
  const cmp = compareParticipantResults(challengerRes, opponentRes);
  const winnerUid = cmp < 0 ? latest.challengerUid : cmp > 0 ? latest.opponentUid : 'draw';
  const scoreChallenger: 1 | 0.5 | 0 = cmp < 0 ? 1 : cmp > 0 ? 0 : 0.5;

  // Read both public profiles to compute Elo & update duelsPlayed/duelsWon
  const challengerProfRef = doc(db, 'public_profiles', latest.challengerUsername);
  const opponentProfRef = doc(db, 'public_profiles', latest.opponentUsername);

  let ratingDelta = 16;
  let challengerProf: PublicCompetitiveProfile | null = null;
  let opponentProf: PublicCompetitiveProfile | null = null;

  try {
    const [cSnap, oSnap] = await Promise.all([getDoc(challengerProfRef), getDoc(opponentProfRef)]);
    if (cSnap.exists()) challengerProf = cSnap.data() as PublicCompetitiveProfile;
    if (oSnap.exists()) opponentProf = oSnap.data() as PublicCompetitiveProfile;
  } catch (err) {
    console.warn('Could not fetch rival profiles for Elo calculation:', err);
  }

  const elo = computeEloUpdate(
    challengerProf?.rating ?? 1000,
    opponentProf?.rating ?? 1000,
    scoreChallenger
  );
  ratingDelta = elo.delta;

  await updateDoc(challengeRef, {
    results: mergedResults,
    status: 'completed',
    winnerUid,
    ratingDelta,
    updatedAt: serverTimestamp(),
  });

  // Automatically settle both players' duelsPlayed, duelsWon, rating, and tier
  const settlementTasks: Promise<unknown>[] = [];

  if (challengerProf && latest.status !== 'completed') {
    const won = winnerUid === latest.challengerUid;
    const nextPlayed = (challengerProf.stats.duelsPlayed || 0) + 1;
    const nextWon = (challengerProf.stats.duelsWon || 0) + (won ? 1 : 0);
    settlementTasks.push(
      updateDoc(challengerProfRef, {
        rating: elo.newRatingA,
        tier: getTierForRating(elo.newRatingA),
        stats: {
          ...challengerProf.stats,
          duelsPlayed: nextPlayed,
          duelsWon: Math.min(nextPlayed, nextWon),
        },
        lastChallengeId: latest.id,
        updatedAt: serverTimestamp(),
      }).catch((e) => console.warn('Challenger Elo update skipped:', e))
    );
  }

  if (opponentProf && latest.status !== 'completed') {
    const won = winnerUid === latest.opponentUid;
    const nextPlayed = (opponentProf.stats.duelsPlayed || 0) + 1;
    const nextWon = (opponentProf.stats.duelsWon || 0) + (won ? 1 : 0);
    settlementTasks.push(
      updateDoc(opponentProfRef, {
        rating: elo.newRatingB,
        tier: getTierForRating(elo.newRatingB),
        stats: {
          ...opponentProf.stats,
          duelsPlayed: nextPlayed,
          duelsWon: Math.min(nextPlayed, nextWon),
        },
        lastChallengeId: latest.id,
        updatedAt: serverTimestamp(),
      }).catch((e) => console.warn('Opponent Elo update skipped:', e))
    );
  }

  await Promise.all(settlementTasks);

  return { completed: true, winnerUid, ratingDelta };
}

/**
 * Fetches non-sensitive public designation metadata for official platform accounts
 * (Ultimate Owner, Co-Owners, Admins). Used so lower/peer admins can mask higher-tier
 * rows in Users & Passes even when those higher-tier hierarchy records are hidden from them.
 */
export async function fetchOfficialPublicProfiles(): Promise<PublicCompetitiveProfile[]> {
  try {
    const q = query(
      collection(db, 'public_profiles'),
      where('isOfficialAdmin', '==', true),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PublicCompetitiveProfile);
  } catch {
    return [];
  }
}

