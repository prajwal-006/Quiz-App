import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  BrainCircuit,
  Check,
  Copy,
  Loader2,
  Lock,
  MessageSquarePlus,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Ticket,
} from 'lucide-react';
import {
  fetchAiEntitlements,
  streamAiDoubtSolver,
  type AiCourseEntitlements,
} from '../lib/platformService';
import {
  EXAM_CATEGORY_LABELS,
  getActivePassScopes,
  type ExamCategory,
  type LegalSectionId,
  type PassPurchase,
  type UserProfile,
} from '../types/platform';
import { TestCommentsSection } from './TestCommentsSection';

interface AiDoubtSolverPageProps {
  user: User | null;
  profile: UserProfile | null;
  userPasses: PassPurchase[];
  isAdmin: boolean;
  initialPrompt?: string;
  initialCategory?: ExamCategory;
  onSignIn: () => void;
  onNavigatePasses: () => void;
  onOpenLegal: (section: LegalSectionId) => void;
}

interface DoubtTurn {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
  streaming?: boolean;
}

const COURSE_STARTERS: Record<ExamCategory, string[]> = {
  banking: [
    "Explain the 'Only a few' Syllogism rule with an SBI Clerk example",
    'Fastest shortcut for Boat & Stream upstream/downstream problems',
    'How does RBI Repo Rate change affect inflation & banking liquidity?',
    'Share a 20-second approximation trick for Simplification BODMAS questions',
  ],
  upsc_psc: [
    'Explain Basic Structure Doctrine (Kesavananda Bharati) for UPSC Prelims',
    'Difference between Money Bill (Art. 110) and Financial Bill (Art. 117)',
    'How does Indian Ocean Dipole (IOD) counter El Nino in Indian Monsoon?',
    'Give a crisp 150-word GS Mains framework on Cooperative Federalism',
  ],
  ssc: [
    'Shortcut formula for Trigonometry identities frequently asked in SSC CGL',
    'Explain Conditional Sentences rules for SSC English Error Spotting',
    'Quick trick for Time, Speed & Distance relative motion problems',
  ],
  capf_ac: [
    'Explain Internal Security & Border Management themes for UPSC CAPF AC',
    'Key Indian Polity Fundamental Rights vs DPSP questions asked in CAPF Paper I',
    'Give a crisp 300-word Essay & Counter-Argument structure for CAPF Paper II',
  ],
  state_psc: [
    'Constitutional provisions for Governor Powers & State Legislature (Art. 153–213)',
    'Difference between 73rd and 74th Constitutional Amendments for State PCS Prelims',
    'Quick revision tricks for Modern Indian History chronology & Acts',
  ],
  railways_insurance: [
    'Fastest shortcut for Train Crossing & Platform Length problems in RRB NTPC',
    'Key IRDAI Insurance Terminology & Principle of Indemnity for LIC AAO',
    'High-yield General Science (Physics SI units & Chemistry reactions) for RRB',
  ],
  defence: [
    'Key Indian Military Exercises & participating countries for CDS/AFCAT',
    'Fast trick to solve Mensuration 3D cylinder-cone conversion questions',
  ],
  other: [
    'Percentage-to-fraction conversion table & rapid profit-loss shortcuts',
    'How to solve Blood Relation coded equations without confusion',
  ],
};

// Safe React-only formatter for bold **text**, numbered steps, and bullets (zero raw HTML injection)
function FormattedAiText({ text }: { text: string }) {
  const lines = text.split('\n');

  const renderInline = (line: string) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return (
          <strong key={i} className="font-semibold text-slate-950">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <span key={i}>{part}</span>;
    });
  };

  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-slate-800">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1.5" />;
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#4F46E5] shrink-0" />
              <span>{renderInline(trimmed.slice(2))}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInline(line)}</p>;
      })}
    </div>
  );
}

export function AiDoubtSolverPage({
  user,
  profile,
  userPasses,
  isAdmin,
  initialPrompt,
  initialCategory,
  onSignIn,
  onNavigatePasses,
  onOpenLegal,
}: AiDoubtSolverPageProps) {
  const clientScopes = useMemo(
    () => getActivePassScopes(profile, userPasses),
    [profile, userPasses]
  );

  const hasOptimisticAccess = Boolean(user && (isAdmin || clientScopes.hasAnyActive));

  // Authoritative backend-verified course entitlements
  const [backendEnt, setBackendEnt] = useState<AiCourseEntitlements | null>(null);
  const [verifyingAccess, setVerifyingAccess] = useState<boolean>(
    Boolean(user && !hasOptimisticAccess)
  );
  const [focusCategory, setFocusCategory] = useState<ExamCategory | 'all'>('all');

  const [messages, setMessages] = useState<DoubtTurn[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const consumedPromptRef = useRef<string>('');
  const abortRef = useRef<AbortController | null>(null);

  // Verify user's purchased courses from backend (non-blocking when client already knows pass is active)
  useEffect(() => {
    if (!user) {
      setBackendEnt(null);
      setVerifyingAccess(false);
      return;
    }
    let cancelled = false;
    if (!hasOptimisticAccess) {
      setVerifyingAccess(true);
    }
    void fetchAiEntitlements()
      .then((ent) => {
        if (!cancelled) setBackendEnt(ent);
      })
      .catch(() => {
        if (!cancelled) {
          setBackendEnt({
            hasAnyActivePass: isAdmin || clientScopes.hasAnyActive,
            hasAllAccess: isAdmin || clientScopes.hasAllAccess,
            categories: isAdmin
              ? ['banking', 'upsc_psc', 'ssc', 'defence', 'other']
              : clientScopes.categories,
            activePassName: profile?.activePassName || '',
            isAdmin,
          });
        }
      })
      .finally(() => {
        if (!cancelled) setVerifyingAccess(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, isAdmin, clientScopes, hasOptimisticAccess, profile?.activePassName]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const unlockedCategories = useMemo<ExamCategory[]>(() => {
    if (backendEnt) return backendEnt.categories;
    if (isAdmin || clientScopes.hasAllAccess) {
      return ['banking', 'upsc_psc', 'ssc', 'defence', 'other'];
    }
    return clientScopes.categories;
  }, [backendEnt, isAdmin, clientScopes]);

  const hasAccess = backendEnt
    ? backendEnt.hasAnyActivePass
    : isAdmin || clientScopes.hasAnyActive;

  // Set default focusCategory cleanly when unlocked categories change
  useEffect(() => {
    if (initialCategory && unlockedCategories.includes(initialCategory)) {
      setFocusCategory(initialCategory);
      return;
    }
    if (unlockedCategories.length === 1) {
      setFocusCategory(unlockedCategories[0]);
    } else if (focusCategory !== 'all' && !unlockedCategories.includes(focusCategory)) {
      setFocusCategory('all');
    }
  }, [unlockedCategories, initialCategory, focusCategory]);

  // Pre-fill prompt if navigated from a specific weak topic or mock test question
  useEffect(() => {
    if (initialPrompt && initialPrompt.trim() && consumedPromptRef.current !== initialPrompt) {
      consumedPromptRef.current = initialPrompt;
      setInput(initialPrompt.trim());
    }
  }, [initialPrompt]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({
      behavior: sending ? 'auto' : 'smooth',
      block: 'nearest',
    });
  }, [messages, sending]);

  const activeStarters = useMemo(() => {
    if (focusCategory !== 'all' && unlockedCategories.includes(focusCategory)) {
      return COURSE_STARTERS[focusCategory] || COURSE_STARTERS.banking;
    }
    const combined: string[] = [];
    for (const cat of unlockedCategories) {
      combined.push(...(COURSE_STARTERS[cat] || []).slice(0, 2));
    }
    return combined.slice(0, 6);
  }, [focusCategory, unlockedCategories]);

  const enrolledCourseLabels = useMemo(
    () => unlockedCategories.map((c) => EXAM_CATEGORY_LABELS[c]),
    [unlockedCategories]
  );

  // Scoped Community Comment room matching their enrolled course (zero mismatch)
  const communityScope = useMemo(() => {
    const activeCat =
      focusCategory !== 'all'
        ? focusCategory
        : unlockedCategories.length === 1
        ? unlockedCategories[0]
        : null;
    if (activeCat === 'banking') {
      return {
        scopeId: 'community_banking_doubts',
        scopeTitle: 'Banking Exams Community & Peer Doubts',
      };
    }
    if (activeCat === 'upsc_psc') {
      return {
        scopeId: 'community_upsc_doubts',
        scopeTitle: 'UPSC & State PSC Community & Peer Doubts',
      };
    }
    if (activeCat === 'ssc') {
      return {
        scopeId: 'community_ssc_doubts',
        scopeTitle: 'SSC Exams Community & Peer Doubts',
      };
    }
    return {
      scopeId: 'community_enrolled_doubts',
      scopeTitle: 'ScoreVault Enrolled Learners Discussion & Doubts',
    };
  }, [focusCategory, unlockedCategories]);

  const handleStopStreaming = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setSending(false);
    setMessages((prev) => prev.map((m) => (m.streaming ? { ...m, streaming: false } : m)));
  };

  const handleSendDoubt = async (overrideText?: string) => {
    const questionText = (overrideText ?? input).trim();
    if (!questionText || sending) return;

    setErrorMsg(null);
    const nowTime = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    const userTurn: DoubtTurn = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: questionText,
      timestamp: nowTime,
    };
    const modelTurnId = `m_${Date.now() + 1}`;
    const placeholderTurn: DoubtTurn = {
      id: modelTurnId,
      role: 'model',
      text: '',
      timestamp: nowTime,
      streaming: true,
    };

    const historyForApi = [...messages, userTurn]
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, userTurn, placeholderTurn]);
    setInput('');
    setSending(true);

    const controller = new AbortController();
    abortRef.current = controller;

    let latestLiveText = '';
    let rafId: number | null = null;
    const cancelRaf = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    try {
      const fullReply = await streamAiDoubtSolver(
        {
          messages: historyForApi,
          focusCategory: focusCategory !== 'all' ? focusCategory : undefined,
        },
        (liveText) => {
          latestLiveText = liveText;
          if (rafId === null) {
            rafId = window.requestAnimationFrame(() => {
              rafId = null;
              const snapshotText = latestLiveText;
              setMessages((prev) =>
                prev.map((m) => (m.id === modelTurnId ? { ...m, text: snapshotText } : m))
              );
            });
          }
        },
        controller.signal
      );

      cancelRaf();
      setMessages((prev) =>
        prev.map((m) =>
          m.id === modelTurnId ? { ...m, text: fullReply, streaming: false } : m
        )
      );
    } catch (err) {
      cancelRaf();
      if ((err as Error).name === 'AbortError') return;
      setMessages((prev) => prev.filter((m) => m.id !== modelTurnId || m.text.trim().length > 0));
      setErrorMsg(err instanceof Error ? err.message : 'Could not get an answer from Gemini.');
    } finally {
      cancelRaf();
      abortRef.current = null;
      setSending(false);
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8]">
            <BrainCircuit className="w-4 h-4" />
            Powered by Gemini AI · Course-Verified Doubt Engine
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            AI Doubt Solver
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Get instant step-by-step explanations, shortcuts, and exam-hall tricks tailored strictly
            to your enrolled course.
          </p>
        </div>

        {hasAccess && !verifyingAccess && (
          <div className="inline-flex items-center gap-2 px-3.5 py-2 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-900 self-start md:self-auto">
            <ShieldCheck className="w-4 h-4 text-[#059669] shrink-0" />
            <span>
              Unlocked:{' '}
              {backendEnt?.hasAllAccess || clientScopes.hasAllAccess
                ? 'All Courses (Banking, UPSC, SSC & More)'
                : enrolledCourseLabels.join(' + ')}
            </span>
          </div>
        )}
      </div>

      {/* Loading / Gate / Active Doubt Solver */}
      {verifyingAccess ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-3">
          <Loader2 className="w-6 h-6 text-[#1D4ED8] animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-600">
            Verifying your enrolled course access from backend...
          </p>
        </div>
      ) : !user || !hasAccess ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#1D4ED8] flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-2 max-w-lg mx-auto">
            <h2 className="text-xl font-bold text-slate-900">
              Unlock Course-Scoped Gemini AI Doubt Solver
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Enroll in a Banking Pass, UPSC Pass, or All-Access Pass to unlock 24×7 instant AI
              doubt solving, step-by-step shortcuts, personalized study timetables, and full
              analytics.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {!user ? (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-xl cursor-pointer"
              >
                Register / Login
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onNavigatePasses}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-xl cursor-pointer"
              >
                <Ticket className="w-4 h-4" />
                View Course Passes
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      ) : (
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs flex flex-col">
          {/* Top Scope Bar */}
          <div className="px-5 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-blue-300 inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Active Scope:
              </span>

              {unlockedCategories.length > 1 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFocusCategory('all')}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                      focusCategory === 'all'
                        ? 'bg-[#1D4ED8] text-white'
                        : 'bg-white/10 text-slate-200 hover:bg-white/20'
                    }`}
                  >
                    All My Courses
                  </button>
                  {unlockedCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setFocusCategory(cat)}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                        focusCategory === cat
                          ? 'bg-[#1D4ED8] text-white'
                          : 'bg-white/10 text-slate-200 hover:bg-white/20'
                      }`}
                    >
                      {EXAM_CATEGORY_LABELS[cat]}
                    </button>
                  ))}
                </div>
              ) : (
                <span className="px-2.5 py-1 text-[11px] font-semibold bg-[#1D4ED8] text-white rounded-md">
                  {enrolledCourseLabels[0] || 'Enrolled Course'}
                </span>
              )}
            </div>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setErrorMsg(null);
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-300 hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                New Doubt
              </button>
            )}
          </div>

          {/* Conversation Canvas */}
          <div className="p-5 sm:p-6 min-h-[340px] max-h-[540px] overflow-y-auto space-y-5 bg-slate-50/40">
            {messages.length === 0 ? (
              <div className="py-6 space-y-6">
                <div className="text-center space-y-1.5 max-w-lg mx-auto">
                  <div className="w-11 h-11 rounded-2xl bg-blue-50 text-[#1D4ED8] flex items-center justify-center mx-auto">
                    <MessageSquarePlus className="w-5 h-5" />
                  </div>
                  <h2 className="text-base font-bold text-slate-900">
                    Ask any{' '}
                    {focusCategory !== 'all'
                      ? EXAM_CATEGORY_LABELS[focusCategory]
                      : enrolledCourseLabels.join(' or ')}{' '}
                    doubt
                  </h2>
                  <p className="text-xs text-slate-500">
                    Paste a tricky mock test question, ask for a formula shortcut, or clarify a
                    concept. Gemini verifies your active course plan from the backend before
                    answering.
                  </p>
                </div>

                {/* Course-Matched Starter Prompts */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-3xl mx-auto">
                  {activeStarters.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => void handleSendDoubt(starter)}
                      className="text-left p-3.5 bg-white hover:bg-indigo-50/60 border border-slate-200 hover:border-[#4F46E5]/40 rounded-xl text-xs font-medium text-slate-700 hover:text-[#4F46E5] transition-colors cursor-pointer"
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((turn) => {
                const waitingFirstToken = turn.role === 'model' && turn.streaming && !turn.text;
                return (
                  <div
                    key={turn.id}
                    className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[88%] sm:max-w-[80%] rounded-2xl px-4 py-3.5 ${
                        turn.role === 'user'
                          ? 'bg-[#4F46E5] text-white'
                          : 'bg-white border border-slate-200/90 text-slate-800 shadow-2xs'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-4 mb-1.5">
                        <span
                          className={`text-[11px] font-semibold ${
                            turn.role === 'user' ? 'text-indigo-100' : 'text-[#4F46E5]'
                          }`}
                        >
                          {turn.role === 'user' ? 'Your Doubt' : 'Gemini AI Doubt Solver'}
                        </span>
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[10px] font-mono ${
                              turn.role === 'user' ? 'text-indigo-200' : 'text-slate-400'
                            }`}
                          >
                            {turn.timestamp}
                          </span>
                          {turn.role === 'model' && !turn.streaming && turn.text && (
                            <button
                              type="button"
                              onClick={() => handleCopy(turn.id, turn.text)}
                              className="text-slate-400 hover:text-slate-700 cursor-pointer"
                              title="Copy explanation"
                            >
                              {copiedId === turn.id ? (
                                <Check className="w-3.5 h-3.5 text-[#0D9488]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>

                      {waitingFirstToken ? (
                        <div className="inline-flex items-center gap-2 text-xs text-slate-500 py-1">
                          <Loader2 className="w-3.5 h-3.5 text-[#4F46E5] animate-spin" />
                          <span>Thinking...</span>
                        </div>
                      ) : turn.role === 'user' ? (
                        <p className="text-sm whitespace-pre-wrap leading-relaxed">{turn.text}</p>
                      ) : (
                        <FormattedAiText text={turn.text} />
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {errorMsg && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-[#DC2626]">
                {errorMsg}
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Input Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendDoubt();
            }}
            className="p-4 bg-white border-t border-slate-200/80 flex items-end gap-2.5"
          >
            <textarea
              rows={2}
              value={input}
              disabled={sending}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendDoubt();
                }
              }}
              placeholder={`Paste your ${
                focusCategory !== 'all'
                  ? EXAM_CATEGORY_LABELS[focusCategory]
                  : enrolledCourseLabels.join(' / ')
              } question or concept doubt here... (Press Enter to send)`}
              className="flex-1 resize-none px-3.5 py-2.5 text-sm bg-slate-50/80 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#4F46E5] disabled:opacity-60"
            />
            {sending ? (
              <button
                type="button"
                onClick={handleStopStreaming}
                className="inline-flex items-center gap-1.5 px-4 py-3 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer shrink-0"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-3 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-50 rounded-xl transition-colors cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
                Solve
              </button>
            )}
          </form>
        </section>
      )}

      {/* Modern EdTech Community Comments & Peer Discussion Screen at the End of the Screen */}
      <section className="pt-2">
        <TestCommentsSection
          scopeType="exam"
          scopeId={communityScope.scopeId}
          scopeTitle={communityScope.scopeTitle}
          user={user}
          displayName={profile?.displayName}
          onSignIn={onSignIn}
          onOpenLegal={onOpenLegal}
        />
      </section>
    </div>
  );
}
