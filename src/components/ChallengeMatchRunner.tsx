import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Flag,
  Loader2,
  Play,
  Swords,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { fetchQuestionsForTest } from '../lib/platformService';
import {
  acceptChallenge,
  compareParticipantResults,
  joinChallengeByInvite,
  markLiveReady,
  submitChallengeResult,
  subscribeToChallengeById,
} from '../lib/rivalsService';
import {
  CHALLENGE_FORMATS,
  type ChallengeParticipantResult,
  type ChallengeSubject,
  type CompetitionChallenge,
  type MockTest,
  type PublicCompetitiveProfile,
  type UpscTreeNode,
} from '../types/platform';

interface ArenaQuestion {
  id: string;
  topic: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

const FALLBACK_ARENA_BANK: Record<ChallengeSubject, ArenaQuestion[]> = {
  Polity: [
    {
      id: 'pol_1',
      topic: 'Polity · Fundamental Rights',
      prompt: 'Which Article of the Indian Constitution empowers the Supreme Court to issue writs for the enforcement of Fundamental Rights?',
      options: ['Article 14', 'Article 32', 'Article 136', 'Article 226'],
      correctIndex: 1,
      explanation: 'Article 32 confers the right to constitutional remedies directly before the Supreme Court.',
    },
    {
      id: 'pol_2',
      topic: 'Polity · Parliament',
      prompt: 'A Money Bill passed by the Lok Sabha must be returned by the Rajya Sabha within how many days?',
      options: ['7 days', '14 days', '30 days', '60 days'],
      correctIndex: 1,
      explanation: 'Under Article 109, the Rajya Sabha must return a Money Bill within 14 days.',
    },
    {
      id: 'pol_3',
      topic: 'Polity · Schedules',
      prompt: 'Provisions relating to disqualification of legislators on the ground of defection are contained in which Schedule?',
      options: ['Eighth Schedule', 'Ninth Schedule', 'Tenth Schedule', 'Eleventh Schedule'],
      correctIndex: 2,
      explanation: 'The Tenth Schedule was inserted by the 52nd Constitutional Amendment Act, 1985.',
    },
  ],
  Economy: [
    {
      id: 'eco_1',
      topic: 'Economy · Monetary Policy',
      prompt: 'When the Reserve Bank of India increases the Cash Reserve Ratio (CRR), what is the immediate impact on commercial bank liquidity?',
      options: [
        'Liquidity increases in the banking system',
        'Liquidity decreases as banks hold more reserves with RBI',
        'Repo rate automatically drops to zero',
        'Fiscal deficit decreases directly',
      ],
      correctIndex: 1,
      explanation: 'A higher CRR requires banks to park more deposits with the RBI, absorbing market liquidity.',
    },
    {
      id: 'eco_2',
      topic: 'Economy · Fiscal Policy',
      prompt: 'Primary Deficit is defined as:',
      options: [
        'Revenue Deficit minus Grants',
        'Fiscal Deficit minus Interest Payments',
        'Total Expenditure minus Tax Revenue',
        'Capital Expenditure minus Borrowings',
      ],
      correctIndex: 1,
      explanation: 'Primary Deficit = Fiscal Deficit − Interest Payments on previous borrowings.',
    },
  ],
  History: [
    {
      id: 'his_1',
      topic: 'History · Modern India',
      prompt: 'Which Act first introduced separate electorates for Muslims in British India?',
      options: [
        'Indian Councils Act, 1892',
        'Indian Councils Act, 1909 (Morley-Minto Reforms)',
        'Government of India Act, 1919',
        'Government of India Act, 1935',
      ],
      correctIndex: 1,
      explanation: 'The Morley-Minto Reforms of 1909 introduced communal representation via separate electorates.',
    },
    {
      id: 'his_2',
      topic: 'History · Ancient India',
      prompt: 'The Iron Pillar at Mehrauli (Delhi) is associated with which Gupta ruler?',
      options: ['Samudragupta', 'Chandragupta II', 'Kumaragupta I', 'Skandagupta'],
      correctIndex: 1,
      explanation: 'The inscription refers to King Chandra, widely identified with Chandragupta II Vikramaditya.',
    },
  ],
  Geography: [
    {
      id: 'geo_1',
      topic: 'Geography · Drainage',
      prompt: 'Which of the following Indian rivers flows through a rift valley into the Arabian Sea?',
      options: ['Godavari', 'Krishna', 'Narmada', 'Mahanadi'],
      correctIndex: 2,
      explanation: 'The Narmada and Tapi flow westward through structural rift valleys into the Arabian Sea.',
    },
    {
      id: 'geo_2',
      topic: 'Geography · Climatology',
      prompt: 'Western Disturbances that bring winter rainfall to northwestern India originate primarily over the:',
      options: ['Bay of Bengal', 'Mediterranean Sea', 'South China Sea', 'Arabian Sea'],
      correctIndex: 1,
      explanation: 'Western Disturbances are extratropical storms originating in the Mediterranean region.',
    },
  ],
  Environment: [
    {
      id: 'env_1',
      topic: 'Environment · Biodiversity',
      prompt: 'Which international convention deals specifically with the conservation and sustainable use of wetlands?',
      options: ['Basel Convention', 'Ramsar Convention', 'Rotterdam Convention', 'Stockholm Convention'],
      correctIndex: 1,
      explanation: 'The Ramsar Convention (1971) provides the framework for wetland conservation globally.',
    },
    {
      id: 'env_2',
      topic: 'Environment · Protected Areas',
      prompt: 'Keibul Lamjao National Park, the world’s only floating national park, is situated in:',
      options: ['Assam', 'Manipur', 'Meghalaya', 'Sikkim'],
      correctIndex: 1,
      explanation: 'Keibul Lamjao is located on Loktak Lake in Manipur and is the habitat of the Sangai deer.',
    },
  ],
  'Sci-Tech': [
    {
      id: 'sci_1',
      topic: 'Sci-Tech · Space',
      prompt: 'India’s Aditya-L1 solar observatory is positioned in a halo orbit around which Sun-Earth Lagrange point?',
      options: ['L1', 'L2', 'L4', 'L5'],
      correctIndex: 0,
      explanation: 'Lagrange point L1 (~1.5 million km from Earth) offers an uninterrupted view of the Sun.',
    },
    {
      id: 'sci_2',
      topic: 'Sci-Tech · Biotech',
      prompt: 'In CRISPR-Cas9 gene editing, what role does the Cas9 protein perform?',
      options: [
        'Acts as a molecular scissor that cuts DNA at a targeted site',
        'Transports amino acids to ribosomes',
        'Synthesizes ATP in mitochondria',
        'Encodes antibodies directly',
      ],
      correctIndex: 0,
      explanation: 'Cas9 is an endonuclease guided by RNA to cleave DNA at a precise genomic locus.',
    },
  ],
  CSAT: [
    {
      id: 'csat_1',
      topic: 'CSAT · Quantitative Aptitude',
      prompt: 'A train 180 m long passes a pole in 9 seconds. What is its speed in km/h?',
      options: ['54 km/h', '64 km/h', '72 km/h', '80 km/h'],
      correctIndex: 2,
      explanation: 'Speed = 180 / 9 = 20 m/s = 20 × (18/5) = 72 km/h.',
    },
    {
      id: 'csat_2',
      topic: 'CSAT · Number System',
      prompt: 'If the price of an article is increased by 25% and then decreased by 20%, what is the net percentage change?',
      options: ['0% (No change)', '5% increase', '5% decrease', '2% decrease'],
      correctIndex: 0,
      explanation: '100 → 125 → 125 × 0.8 = 100, resulting in 0% net change.',
    },
  ],
  'Full GS': [],
};

function buildChallengeQuestions(
  challenge: CompetitionChallenge,
  loadedQuestions: ArenaQuestion[]
): ArenaQuestion[] {
  const allFallback: ArenaQuestion[] = [
    ...FALLBACK_ARENA_BANK.Polity,
    ...FALLBACK_ARENA_BANK.Economy,
    ...FALLBACK_ARENA_BANK.History,
    ...FALLBACK_ARENA_BANK.Geography,
    ...FALLBACK_ARENA_BANK.Environment,
    ...FALLBACK_ARENA_BANK['Sci-Tech'],
    ...FALLBACK_ARENA_BANK.CSAT,
  ];

  const subjectFallback =
    challenge.subject === 'Full GS'
      ? allFallback
      : [...(FALLBACK_ARENA_BANK[challenge.subject] || []), ...allFallback];

  const pool = loadedQuestions.length > 0 ? loadedQuestions : subjectFallback;
  const targetCount = Math.min(challenge.questionCount, Math.max(pool.length, 5));
  const picked: ArenaQuestion[] = [];
  for (let i = 0; i < targetCount; i += 1) {
    const base = pool[i % pool.length];
    picked.push({
      ...base,
      id: `${base.id}_${i}`,
    });
  }
  return picked;
}

function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface ChallengeMatchRunnerProps {
  challengeId: string;
  myUid: string | null;
  myPublicProfile: PublicCompetitiveProfile | null;
  displayName: string;
  tests: MockTest[];
  upscNodes: UpscTreeNode[];
  onBack: () => void;
  onSignIn: () => void;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

export const ChallengeMatchRunner: React.FC<ChallengeMatchRunnerProps> = ({
  challengeId,
  myUid,
  myPublicProfile,
  displayName,
  tests,
  upscNodes,
  onBack,
  onSignIn,
  onNotify,
}) => {
  const [challenge, setChallenge] = useState<CompetitionChallenge | null>(null);
  const [loadingChallenge, setLoadingChallenge] = useState(true);
  const [questions, setQuestions] = useState<ArenaQuestion[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);

  // Play session state
  const [phase, setPhase] = useState<'lobby' | 'playing' | 'summary'>('lobby');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [secondsLeft, setSecondsLeft] = useState(720);
  const [submitting, setSubmitting] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const startedAtMsRef = useRef<number>(Date.now());
  const autoSubmittedRef = useRef(false);

  useEffect(() => {
    setLoadingChallenge(true);
    const unsub = subscribeToChallengeById(challengeId, (data) => {
      setChallenge(data);
      setLoadingChallenge(false);
    });
    return () => unsub();
  }, [challengeId]);

  // Load questions once challenge is known
  useEffect(() => {
    if (!challenge) return;
    let cancelled = false;
    setLoadingQuestions(true);

    const load = async () => {
      let raw: ArenaQuestion[] = [];
      // 1. Check UPSC tree test node
      const upscTest = upscNodes.find((n) => n.id === challenge.testId && Array.isArray(n.questions));
      if (upscTest && upscTest.questions && upscTest.questions.length > 0) {
        raw = upscTest.questions.map((q) => ({
          id: q.id,
          topic: q.topic || challenge.subject,
          prompt: q.prompt,
          options: q.options,
          correctIndex: q.correctIndex,
          explanation: q.explanation || '',
        }));
      } else if (challenge.testId && !challenge.testId.startsWith('arena_')) {
        const matchedMockTest = tests.find((t) => t.id === challenge.testId);
        if (matchedMockTest) {
          try {
            const fetched = await fetchQuestionsForTest(matchedMockTest, false);
            raw = fetched.map((q) => ({
              id: q.id,
              topic: q.topic || challenge.subject,
              prompt: q.prompt,
              options: q.options,
              correctIndex: q.correctIndex,
              explanation: q.explanation || '',
            }));
          } catch {
            raw = [];
          }
        }
      }

      if (!cancelled) {
        setQuestions(buildChallengeQuestions(challenge, raw));
        setLoadingQuestions(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [challenge?.id, challenge?.testId, challenge?.subject, challenge?.questionCount, tests, upscNodes]);

  // Auto-transition to summary if user already submitted this challenge
  useEffect(() => {
    if (!challenge || !myUid) return;
    if (challenge.results?.[myUid] && phase === 'lobby') {
      setPhase('summary');
    }
  }, [challenge, myUid, phase]);

  // Auto-start when Live Synced both players are ready
  useEffect(() => {
    if (!challenge || !myUid) return;
    if (
      phase === 'lobby' &&
      challenge.mode === 'live_synced' &&
      challenge.status === 'in_progress' &&
      challenge.participantUids.includes(myUid) &&
      !challenge.results?.[myUid] &&
      questions.length > 0
    ) {
      startedAtMsRef.current = Date.now();
      setSecondsLeft(challenge.durationMinutes * 60);
      autoSubmittedRef.current = false;
      setPhase('playing');
    }
  }, [challenge, myUid, phase, questions.length]);

  const handleFinishMatch = async () => {
    if (!challenge || !myUid || submitting) return;
    setSubmitting(true);
    try {
      const elapsedSeconds = Math.max(
        1,
        Math.round((Date.now() - startedAtMsRef.current) / 1000)
      );
      let correctCount = 0;
      let wrongCount = 0;
      questions.forEach((q, idx) => {
        const picked = answers[idx];
        if (picked === undefined) return;
        if (picked === q.correctIndex) correctCount += 1;
        else wrongCount += 1;
      });
      const attempted = correctCount + wrongCount;
      const netMarks = Number(
        (
          correctCount * (challenge.markingPositive || 2) -
          wrongCount * (challenge.markingNegative || 0.66)
        ).toFixed(2)
      );
      const maxMarks = Number((questions.length * (challenge.markingPositive || 2)).toFixed(2));
      const accuracyPct = attempted > 0 ? Number(((correctCount / attempted) * 100).toFixed(1)) : 0;

      const playerResult: ChallengeParticipantResult = {
        uid: myUid,
        username: myPublicProfile?.usernameLower || 'player',
        displayName: myPublicProfile?.displayName || displayName || 'Aspirant',
        netMarks,
        maxMarks,
        accuracyPct,
        timeTakenSeconds: elapsedSeconds,
        correctCount,
        wrongCount,
        completedAtMs: Date.now(),
      };

      const res = await submitChallengeResult({ challenge, playerResult });
      setPhase('summary');
      if (res.completed) {
        onNotify(
          res.winnerUid === myUid
            ? `Duel won! Elo rating updated (+${res.ratingDelta || 0}).`
            : res.winnerUid === 'draw'
            ? 'Duel ended in a draw!'
            : 'Duel completed! Check the final scoreboard.',
          'success'
        );
      } else {
        onNotify('Score submitted! Waiting for your rival to finish.', 'success');
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Unable to submit challenge score.',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Countdown timer during playing
  useEffect(() => {
    if (phase !== 'playing') return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          if (!autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            void handleFinishMatch();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  const rankedResults = useMemo(() => {
    if (!challenge?.results) return [];
    return Object.values(challenge.results).sort(compareParticipantResults);
  }, [challenge?.results]);

  if (!myUid) {
    return (
      <div className="max-w-lg mx-auto px-4 py-14 text-center space-y-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 space-y-4">
          <Swords className="w-8 h-8 text-[#CA8A04] dark:text-[#FACC15] mx-auto" />
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Competition Challenge Lobby
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Sign in to enter this 1v1 or group competition match.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="px-5 py-2.5 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] text-sm font-bold cursor-pointer"
          >
            Sign In to Join
          </button>
        </div>
      </div>
    );
  }

  if (loadingChallenge) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 flex items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400">
        <Loader2 className="w-5 h-5 animate-spin text-[#EAB308]" />
        Loading competition arena...
      </div>
    );
  }

  if (!challenge) {
    return (
      <div className="max-w-lg mx-auto px-4 py-14 text-center space-y-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 space-y-4">
          <p className="text-base font-bold text-slate-900 dark:text-white">
            Challenge Not Found or Private
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            This competition may have expired, or only invited participants have access.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="px-4 py-2 rounded-xl bg-[#0F172A] text-[#FACC15] text-xs font-bold cursor-pointer"
          >
            Back to Rivals
          </button>
        </div>
      </div>
    );
  }

  const isParticipant = challenge.participantUids.includes(myUid);
  const isOpponentPending = challenge.opponentUid === myUid && challenge.status === 'pending';
  const myReady = Boolean(challenge.readyUids?.includes(myUid));
  const shareUrl = `${window.location.origin}/challenge/${challenge.id}`;
  const formatMeta = CHALLENGE_FORMATS[challenge.format];

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      onNotify('Invite link copied!', 'success');
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      onNotify('Unable to copy link automatically.', 'error');
    }
  };

  const handleStartAsyncNow = async () => {
    if (isOpponentPending) {
      await acceptChallenge(challenge.id);
    }
    startedAtMsRef.current = Date.now();
    setSecondsLeft(challenge.durationMinutes * 60);
    setCurrentIndex(0);
    setAnswers({});
    autoSubmittedRef.current = false;
    setPhase('playing');
  };

  const handleJoinGroup = async () => {
    try {
      await joinChallengeByInvite(challenge, myUid);
      onNotify('Joined competition room!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to join competition.', 'error');
    }
  };

  // PHASE 2: ACTIVE PLAY ARENA
  if (phase === 'playing') {
    const q = questions[currentIndex];
    const answeredCount = Object.keys(answers).length;
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Sticky Arena Top Bar */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#CA8A04] dark:text-[#FACC15] flex items-center gap-1.5">
              <Swords className="w-3.5 h-3.5" />
              {formatMeta.label} · {challenge.subject}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              @{challenge.challengerUsername} vs @{challenge.opponentUsername} · +{challenge.markingPositive} / −{challenge.markingNegative}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-mono text-sm font-extrabold text-slate-900 dark:text-white tabular-nums px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800">
              <Clock className="w-4 h-4 text-[#EAB308]" />
              {formatClock(secondsLeft)}
            </span>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleFinishMatch()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F172A] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0F172A] text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Flag className="w-3.5 h-3.5" />}
              Submit Duel
            </button>
          </div>
        </div>

        {/* Question Card */}
        {q && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-7 space-y-5">
            <div className="flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                Question {currentIndex + 1} / {questions.length}
              </span>
              <span>{q.topic}</span>
            </div>

            <p className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white leading-relaxed">
              {q.prompt}
            </p>

            <div className="space-y-2.5">
              {q.options.map((opt, idx) => {
                const selected = answers[currentIndex] === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() =>
                      setAnswers((prev) => ({
                        ...prev,
                        [currentIndex]: idx,
                      }))
                    }
                    className={`w-full text-left px-4 py-3.5 rounded-xl border text-sm transition-colors cursor-pointer flex items-start gap-3 ${
                      selected
                        ? 'bg-[#FEFCE8] dark:bg-amber-500/15 border-[#EAB308] text-slate-900 dark:text-white font-semibold'
                        : 'bg-white dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-600'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-lg font-mono text-xs font-bold flex items-center justify-center shrink-0 ${
                        selected
                          ? 'bg-[#0F172A] text-[#FACC15] dark:bg-[#FACC15] dark:text-[#0F172A]'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <span className="leading-snug">{opt}</span>
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 disabled:opacity-40 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Previous
              </button>

              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {answeredCount} / {questions.length} answered
              </span>

              {currentIndex < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] text-xs font-bold cursor-pointer"
                >
                  Next
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleFinishMatch()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  Finish & Score
                  <CheckCircle2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // PHASE 1 & 3: LOBBY OR SUMMARY
  const myResult = challenge.results?.[myUid];
  const isCompleted = challenge.status === 'completed';

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Rivals & Challenges
      </button>

      {/* Main Match Card */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-bold text-[#CA8A04] dark:text-[#FACC15]">
                {formatMeta.label}
              </span>
              <span aria-hidden="true">·</span>
              <span>{challenge.subject}</span>
              <span aria-hidden="true">·</span>
              <span>
                {challenge.mode === 'live_synced' ? 'Live Synced' : 'Async 24-Hour Window'}
              </span>
            </div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              @{challenge.challengerUsername} vs @{challenge.opponentUsername}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {challenge.testTitle} · +{challenge.markingPositive} / −{challenge.markingNegative} negative marking
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              {challenge.inviteCode}
            </span>
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedLink ? 'Copied' : 'Share'}
            </button>
          </div>
        </div>

        {/* Non-participant open invite join */}
        {!isParticipant && challenge.allowInviteJoin && !isCompleted && (
          <div className="rounded-xl border border-amber-200 dark:border-[#FACC15]/30 bg-amber-50/70 dark:bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-slate-800 dark:text-slate-200">
              <Users className="w-4 h-4 text-[#CA8A04] dark:text-[#FACC15]" />
              <span>
                Open group competition ({challenge.participantUids.length}/10 players joined).
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleJoinGroup()}
              className="px-4 py-2 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] text-xs font-extrabold cursor-pointer"
            >
              Join Competition
            </button>
          </div>
        )}

        {/* Lobby Controls (before user submits) */}
        {isParticipant && !myResult && !isCompleted && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 sm:p-5 space-y-4">
            {challenge.mode === 'live_synced' ? (
              <>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Zap className="w-4 h-4 text-[#CA8A04] dark:text-[#FACC15]" />
                      Live Synced Waiting Room
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Both players click Ready to start the exact same paper simultaneously.
                    </p>
                  </div>
                  <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                    {challenge.readyUids?.length || 0} / 2 Ready
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={myReady || loadingQuestions}
                    onClick={() => void markLiveReady(challenge, myUid)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] disabled:bg-emerald-600 disabled:text-white text-[#0F172A] text-xs font-extrabold cursor-pointer"
                  >
                    {myReady ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        Ready — Waiting for Rival...
                      </>
                    ) : (
                      <>
                        <Zap className="w-4 h-4" />
                        I&apos;m Ready to Start
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={loadingQuestions}
                    onClick={() => void handleStartAsyncNow()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Start Immediately (Async Fallback)
                  </button>
                </div>
              </>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    Ready to Attempt Your 24-Hour Match?
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {questions.length || challenge.questionCount} questions · {challenge.durationMinutes} mins · Tie-break: Accuracy → Fastest Time.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={loadingQuestions}
                  onClick={() => void handleStartAsyncNow()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] text-xs sm:text-sm font-extrabold cursor-pointer"
                >
                  {loadingQuestions ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Play className="w-4 h-4" />
                  )}
                  Start Competition Now
                </button>
              </div>
            )}
          </div>
        )}

        {/* Scoreboard / Result Summary */}
        {(myResult || rankedResults.length > 0) && (
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Trophy className="w-4 h-4 text-[#CA8A04] dark:text-[#FACC15]" />
                {isCompleted ? 'Final Competition Result' : 'Live Standings (Awaiting Rival)'}
              </h2>
              {isCompleted && typeof challenge.ratingDelta === 'number' && (
                <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  Elo Shift: ±{challenge.ratingDelta}
                </span>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
              {rankedResults.map((res, idx) => {
                const isWinner = isCompleted && challenge.winnerUid === res.uid;
                return (
                  <div
                    key={res.uid}
                    className={`px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 ${
                      isWinner
                        ? 'bg-amber-50/70 dark:bg-amber-500/10'
                        : 'bg-white dark:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-[#0F172A] dark:bg-slate-800 text-[#FACC15] font-mono text-xs font-bold flex items-center justify-center shrink-0">
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {res.displayName}{' '}
                          <span className="font-mono text-xs font-medium text-slate-500 dark:text-slate-400">
                            @{res.username}
                          </span>
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                          {res.correctCount}C · {res.wrongCount}W · {res.accuracyPct}% acc ·{' '}
                          {formatClock(res.timeTakenSeconds)}
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <p className="text-base font-mono font-extrabold text-slate-900 dark:text-white tabular-nums">
                        {res.netMarks.toFixed(2)}{' '}
                        <span className="text-xs font-medium text-slate-400">
                          / {res.maxMarks}
                        </span>
                      </p>
                      {isWinner && (
                        <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                          Winner
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
