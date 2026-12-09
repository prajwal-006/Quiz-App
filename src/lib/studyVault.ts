import type {
  ConfidenceTag,
  ExamHallStyle,
  ExamMode,
  GradedResult,
  GradedSolution,
  MockTest,
} from '../types/platform';

export interface SavedVaultQuestion {
  id: string;
  testId: string;
  testTitle: string;
  examId: string;
  examName: string;
  topic: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  lastSelectedOption: number | null;
  explanation: string;
  source: 'mistake' | 'bookmark';
  isBookmarked: boolean;
  isMistake: boolean;
  mastered: boolean;
  note?: string;
  savedAt: number;
}

export interface ExamSessionDraft {
  testId: string;
  testTitle?: string;
  totalQuestions?: number;
  mode: ExamMode;
  hallStyle?: ExamHallStyle;
  currentIndex: number;
  answers: Record<string, number>;
  confidenceTags?: Record<string, ConfidenceTag>;
  visitedIds?: string[];
  markedIds: string[];
  bookmarkedIds: string[];
  eliminated: Record<string, number[]>;
  questionTimes: Record<string, number>;
  elapsedSeconds: number;
  secondsLeft: number;
  tabSwitches: number;
  updatedAt: number;
}

export interface StudyGoalConfig {
  targetExamName: string;
  targetExamDateIso: string; // YYYY-MM-DD
  dailyQuestionGoal: number;
}

export interface ReportedQuestionIssue {
  id: string;
  testId: string;
  questionId: string;
  questionNumber: number;
  reason: string;
  details: string;
  createdAt: number;
}

function vaultKey(uid: string | null | undefined): string {
  return `prashna_study_vault_v1_${uid || 'guest'}`;
}

function draftPrefix(uid: string | null | undefined): string {
  return `prashna_exam_draft_v1_${uid || 'guest'}_`;
}

function draftKey(uid: string | null | undefined, testId: string, mode: ExamMode): string {
  return `${draftPrefix(uid)}${testId}_${mode}`;
}

function goalKey(uid: string | null | undefined): string {
  return `scorevault_study_goal_v1_${uid || 'guest'}`;
}

function issueReportKey(uid: string | null | undefined): string {
  return `scorevault_question_reports_v1_${uid || 'guest'}`;
}

function defaultTargetDateIso(daysAhead = 45): string {
  const dt = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function loadStudyGoal(uid: string | null | undefined): StudyGoalConfig {
  const fallback: StudyGoalConfig = {
    targetExamName: 'SBI Clerk 2026',
    targetExamDateIso: defaultTargetDateIso(45),
    dailyQuestionGoal: 25,
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(goalKey(uid));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StudyGoalConfig>;
    return {
      targetExamName:
        typeof parsed.targetExamName === 'string' && parsed.targetExamName.trim()
          ? parsed.targetExamName.trim()
          : fallback.targetExamName,
      targetExamDateIso:
        typeof parsed.targetExamDateIso === 'string' && parsed.targetExamDateIso.trim()
          ? parsed.targetExamDateIso.trim()
          : fallback.targetExamDateIso,
      dailyQuestionGoal:
        typeof parsed.dailyQuestionGoal === 'number' && parsed.dailyQuestionGoal >= 5
          ? Math.min(300, Math.round(parsed.dailyQuestionGoal))
          : fallback.dailyQuestionGoal,
    };
  } catch {
    return fallback;
  }
}

export function saveStudyGoal(uid: string | null | undefined, config: StudyGoalConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(goalKey(uid), JSON.stringify(config));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function saveQuestionIssueReport(
  uid: string | null | undefined,
  report: Omit<ReportedQuestionIssue, 'id' | 'createdAt'>
): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(issueReportKey(uid));
    const list: ReportedQuestionIssue[] = raw ? JSON.parse(raw) : [];
    const next: ReportedQuestionIssue[] = [
      {
        ...report,
        id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        createdAt: Date.now(),
      },
      ...(Array.isArray(list) ? list : []),
    ].slice(0, 100);
    window.localStorage.setItem(issueReportKey(uid), JSON.stringify(next));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadStudyVault(uid: string | null | undefined): SavedVaultQuestion[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(vaultKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedVaultQuestion[]) : [];
  } catch {
    return [];
  }
}

export function saveStudyVault(uid: string | null | undefined, items: SavedVaultQuestion[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(vaultKey(uid), JSON.stringify(items.slice(0, 400)));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function recordResultToStudyVault(params: {
  uid: string | null | undefined;
  test: MockTest;
  examName: string;
  result: GradedResult;
  bookmarkedQuestionIds?: string[];
}): SavedVaultQuestion[] {
  const existing = loadStudyVault(params.uid);
  const byId = new Map<string, SavedVaultQuestion>(existing.map((item) => [item.id, item]));
  const bookmarkedSet = new Set(params.bookmarkedQuestionIds ?? []);
  const now = Date.now();

  params.result.solutions.forEach((sol) => {
    const isWrong = sol.outcome === 'incorrect';
    const isBookmarked = bookmarkedSet.has(sol.id);
    const prev = byId.get(sol.id);

    if (isWrong || isBookmarked || prev) {
      byId.set(sol.id, {
        id: sol.id,
        testId: params.test.id,
        testTitle: params.test.title,
        examId: params.test.examId,
        examName: params.examName,
        topic: sol.topic,
        prompt: sol.prompt,
        options: sol.options,
        correctIndex: sol.correctIndex,
        lastSelectedOption: sol.selectedOption,
        explanation: sol.explanation,
        source: isWrong ? 'mistake' : prev?.source ?? 'bookmark',
        isBookmarked: isBookmarked || Boolean(prev?.isBookmarked),
        isMistake: isWrong || Boolean(prev?.isMistake),
        mastered: isWrong ? false : sol.outcome === 'correct' ? true : Boolean(prev?.mastered),
        note: prev?.note,
        savedAt: now,
      });
    }
  });

  const merged = Array.from(byId.values()).sort((a, b) => b.savedAt - a.savedAt);
  saveStudyVault(params.uid, merged);
  return merged;
}

export function toggleBookmarkSolutionInVault(params: {
  uid: string | null | undefined;
  test: MockTest;
  examName: string;
  solution: GradedSolution;
}): SavedVaultQuestion[] {
  const existing = loadStudyVault(params.uid);
  const byId = new Map<string, SavedVaultQuestion>(existing.map((item) => [item.id, item]));
  const prev = byId.get(params.solution.id);

  if (prev) {
    const nextBookmarked = !prev.isBookmarked;
    if (!nextBookmarked && !prev.isMistake && !prev.note?.trim()) {
      byId.delete(params.solution.id);
    } else {
      byId.set(params.solution.id, {
        ...prev,
        isBookmarked: nextBookmarked,
        savedAt: Date.now(),
      });
    }
  } else {
    byId.set(params.solution.id, {
      id: params.solution.id,
      testId: params.test.id,
      testTitle: params.test.title,
      examId: params.test.examId,
      examName: params.examName,
      topic: params.solution.topic,
      prompt: params.solution.prompt,
      options: params.solution.options,
      correctIndex: params.solution.correctIndex,
      lastSelectedOption: params.solution.selectedOption,
      explanation: params.solution.explanation,
      source: 'bookmark',
      isBookmarked: true,
      isMistake: params.solution.outcome === 'incorrect',
      mastered: params.solution.outcome === 'correct',
      savedAt: Date.now(),
    });
  }

  const nextList = Array.from(byId.values()).sort((a, b) => b.savedAt - a.savedAt);
  saveStudyVault(params.uid, nextList);
  return nextList;
}

export function saveSolutionNoteToVault(params: {
  uid: string | null | undefined;
  test: MockTest;
  examName: string;
  solution: GradedSolution;
  note: string;
}): SavedVaultQuestion[] {
  const existing = loadStudyVault(params.uid);
  const byId = new Map<string, SavedVaultQuestion>(existing.map((item) => [item.id, item]));
  const prev = byId.get(params.solution.id);
  const trimmed = params.note.trim();

  if (prev) {
    byId.set(params.solution.id, {
      ...prev,
      note: trimmed || undefined,
      isBookmarked: trimmed ? true : prev.isBookmarked,
      savedAt: Date.now(),
    });
  } else if (trimmed) {
    byId.set(params.solution.id, {
      id: params.solution.id,
      testId: params.test.id,
      testTitle: params.test.title,
      examId: params.test.examId,
      examName: params.examName,
      topic: params.solution.topic,
      prompt: params.solution.prompt,
      options: params.solution.options,
      correctIndex: params.solution.correctIndex,
      lastSelectedOption: params.solution.selectedOption,
      explanation: params.solution.explanation,
      source: 'bookmark',
      isBookmarked: true,
      isMistake: params.solution.outcome === 'incorrect',
      mastered: params.solution.outcome === 'correct',
      note: trimmed,
      savedAt: Date.now(),
    });
  }

  const nextList = Array.from(byId.values()).sort((a, b) => b.savedAt - a.savedAt);
  saveStudyVault(params.uid, nextList);
  return nextList;
}

export function updateVaultQuestionNote(
  uid: string | null | undefined,
  questionId: string,
  note: string
): SavedVaultQuestion[] {
  const trimmed = note.trim();
  const list = loadStudyVault(uid).map((item) =>
    item.id === questionId ? { ...item, note: trimmed || undefined, savedAt: Date.now() } : item
  );
  saveStudyVault(uid, list);
  return list;
}

export function markVaultQuestionMastered(
  uid: string | null | undefined,
  questionId: string,
  mastered: boolean
): SavedVaultQuestion[] {
  const list = loadStudyVault(uid).map((item) =>
    item.id === questionId ? { ...item, mastered, savedAt: Date.now() } : item
  );
  saveStudyVault(uid, list);
  return list;
}

export function removeVaultQuestion(
  uid: string | null | undefined,
  questionId: string
): SavedVaultQuestion[] {
  const list = loadStudyVault(uid).filter((item) => item.id !== questionId);
  saveStudyVault(uid, list);
  return list;
}

export function saveExamDraft(uid: string | null | undefined, draft: ExamSessionDraft): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(draftKey(uid, draft.testId, draft.mode), JSON.stringify(draft));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadExamDraft(
  uid: string | null | undefined,
  testId: string,
  mode: ExamMode
): ExamSessionDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(draftKey(uid, testId, mode));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ExamSessionDraft;
    // Expire drafts older than 24 hours
    if (!parsed || Date.now() - (parsed.updatedAt || 0) > 24 * 60 * 60 * 1000) {
      window.localStorage.removeItem(draftKey(uid, testId, mode));
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function listActiveExamDrafts(uid: string | null | undefined): ExamSessionDraft[] {
  if (typeof window === 'undefined') return [];
  const prefix = draftPrefix(uid);
  const results: ExamSessionDraft[] = [];
  const now = Date.now();
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key || !key.startsWith(prefix)) continue;
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw) as ExamSessionDraft;
        if (!parsed || !parsed.testId || now - (parsed.updatedAt || 0) > 24 * 60 * 60 * 1000) {
          continue;
        }
        const answeredCount = Object.keys(parsed.answers || {}).length;
        if (answeredCount > 0 || (parsed.elapsedSeconds || 0) >= 3) {
          results.push(parsed);
        }
      } catch {
        // Ignore malformed entries
      }
    }
  } catch {
    return [];
  }
  return results.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function clearExamDraft(
  uid: string | null | undefined,
  testId: string,
  mode: ExamMode
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(draftKey(uid, testId, mode));
  } catch {
    // Ignore
  }
}

export function clearAllExamDraftsForTest(
  uid: string | null | undefined,
  testId: string
): void {
  clearExamDraft(uid, testId, 'timed');
  clearExamDraft(uid, testId, 'practice');
}

const SUBMITTED_SESSIONS_KEY = 'sv_submitted_attempt_sessions_v1';
const LAST_RESULT_CACHE_KEY = 'sv_last_graded_result_v1';

export function markAttemptSessionLocked(sessionKey: string, attemptId: string): void {
  if (typeof window === 'undefined' || !sessionKey) return;
  try {
    const raw = window.sessionStorage.getItem(SUBMITTED_SESSIONS_KEY);
    const map: Record<string, string> = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[sessionKey] = attemptId;
    window.sessionStorage.setItem(SUBMITTED_SESSIONS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

export function getLockedAttemptIdForSession(sessionKey: string | undefined): string | null {
  if (typeof window === 'undefined' || !sessionKey) return null;
  try {
    const raw = window.sessionStorage.getItem(SUBMITTED_SESSIONS_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, string>;
    return map[sessionKey] || null;
  } catch {
    return null;
  }
}

export function cacheSubmittedResultSnapshot(
  attemptKey: string,
  snapshot: { test: MockTest; result: GradedResult }
): void {
  if (typeof window === 'undefined' || !attemptKey) return;
  try {
    window.sessionStorage.setItem(
      `${LAST_RESULT_CACHE_KEY}_${attemptKey}`,
      JSON.stringify(snapshot)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSubmittedResultSnapshot(
  attemptKey: string
): { test: MockTest; result: GradedResult } | null {
  if (typeof window === 'undefined' || !attemptKey) return null;
  try {
    const raw = window.sessionStorage.getItem(`${LAST_RESULT_CACHE_KEY}_${attemptKey}`);
    if (!raw) return null;
    return JSON.parse(raw) as { test: MockTest; result: GradedResult };
  } catch {
    return null;
  }
}

