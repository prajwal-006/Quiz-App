import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Headphones,
  Loader2,
  Mail,
  Maximize2,
  MessageCircle,
  Mic,
  MicOff,
  Minimize2,
  Phone,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { DEFAULT_CHATBOT_FAQS, DEFAULT_SITE_SETTINGS } from '../data/seedPlatform';
import { getFullExamPathLabel } from '../lib/examTree';
import {
  getSavedPermissionChoice,
  hasAcknowledgedMicPrePrompt,
  markMicPrePromptAcknowledged,
  queryMicrophoneState,
  savePermissionChoice,
  type PermissionRuntimeState,
} from '../lib/permissionsManager';
import {
  getDaysRemaining,
  hasActivePass,
  type Exam,
  type MockTest,
  type PassPlan,
  type SiteSettings,
  type UserProfile,
} from '../types/platform';
import { PermissionPromptModal } from './PermissionPromptModal';

interface SupportChatbotProps {
  siteSettings: SiteSettings;
  passPlans: PassPlan[];
  exams: Exam[];
  tests: MockTest[];
  user: User | null;
  profile: UserProfile | null;
  onOpenPermissions?: () => void;
}

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  createdAt: number;
  streaming?: boolean;
  isError?: boolean;
  retryPrompt?: string;
  showContactCard?: boolean;
  isFollowUp?: boolean;
  followUpOptions?: string[];
}

interface ParsedFollowUp {
  message: string;
  options: string[];
}

const SUPPORT_CARD_TOKEN = '[[SHOW_SUPPORT_CARD]]';

function sanitizeStreamingText(raw: string): string {
  return raw
    .replace(/\[\[SHOW_SUPPORT_CARD\]\]/g, '')
    .replace(/\[\[FOLLOWUP:[\s\S]*?\]\]/g, '')
    .replace(/\[\[[^\]]*$/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trimStart();
}

function parseFollowUpTag(raw: string): ParsedFollowUp | null {
  const match = raw.match(/\[\[FOLLOWUP:(\{[\s\S]*?\})\]\]/);
  if (!match?.[1]) return null;
  try {
    const parsed = JSON.parse(match[1]) as { message?: unknown; options?: unknown };
    const message = typeof parsed.message === 'string' ? parsed.message.trim() : '';
    const options = Array.isArray(parsed.options)
      ? parsed.options
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .map((item) => item.trim())
          .slice(0, 3)
      : [];
    if (!message && options.length === 0) return null;
    return {
      message: message || 'Want to explore any of these next?',
      options,
    };
  } catch {
    return null;
  }
}

function formatTimeShort(ts: number): string {
  return new Date(ts).toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatRecordingSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

// Safe inline formatter supporting **bold**, *italic*, and `code` without raw HTML injection
function renderInlineSegments(line: string, keyPrefix: string) {
  const parts = line.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${keyPrefix}_b_${idx}`} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2 && !part.startsWith('**')) {
      return (
        <em key={`${keyPrefix}_i_${idx}`} className="italic text-slate-700">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={`${keyPrefix}_c_${idx}`}
          className="px-1 py-0.5 rounded bg-slate-100 font-mono text-[11px] text-[#1D4ED8]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={`${keyPrefix}_t_${idx}`}>{part}</Fragment>;
  });
}

function FormattedBotText({ text }: { text: string }) {
  const clean = sanitizeStreamingText(text).trim();
  const lines = clean.split(/\r?\n/);

  return (
    <div className="space-y-1.5">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={`sp_${i}`} className="h-1" />;

        const headingMatch = trimmed.match(/^#{1,4}\s+(.*)$/);
        if (headingMatch) {
          return (
            <p key={`h_${i}`} className="font-bold text-slate-900 pt-1">
              {renderInlineSegments(headingMatch[1], `h_${i}`)}
            </p>
          );
        }

        if (/^[-•*]\s+/.test(trimmed)) {
          return (
            <div key={`li_${i}`} className="flex items-start gap-2 pl-0.5">
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#1D4ED8] shrink-0" />
              <span className="flex-1">
                {renderInlineSegments(trimmed.replace(/^[-•*]\s+/, ''), `li_${i}`)}
              </span>
            </div>
          );
        }

        const numMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
        if (numMatch) {
          return (
            <div key={`ol_${i}`} className="flex items-start gap-2 pl-0.5">
              <span className="font-mono text-[11px] font-semibold text-[#1D4ED8] shrink-0 mt-0.5">
                {numMatch[1]}
              </span>
              <span className="flex-1">{renderInlineSegments(numMatch[2], `ol_${i}`)}</span>
            </div>
          );
        }

        return <p key={`p_${i}`}>{renderInlineSegments(trimmed, `p_${i}`)}</p>;
      })}
    </div>
  );
}

interface SpeechRecognitionResultItem {
  isFinal: boolean;
  0: { transcript: string };
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultItem>;
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort?: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
}

type VoiceStatus = 'idle' | 'listening' | 'recording' | 'transcribing';

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('Could not encode audio recording.'));
        return;
      }
      resolve(result.slice(commaIdx + 1));
    };
    reader.onerror = () => reject(new Error('Could not read audio recording.'));
    reader.readAsDataURL(blob);
  });
}

export function SupportChatbot({
  siteSettings,
  passPlans,
  exams,
  tests,
  user,
  profile,
  onOpenPermissions,
}: SupportChatbotProps) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [showQueriesTray, setShowQueriesTray] = useState(false);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>('idle');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [micPromptOpen, setMicPromptOpen] = useState(false);
  const [micRuntimeState, setMicRuntimeState] = useState<PermissionRuntimeState>('prompt');

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const preferRecorderFallbackRef = useRef(false);
  const discardVoiceOutputRef = useRef(false);
  const baseInputBeforeVoiceRef = useRef('');
  const finalSpeechTranscriptRef = useRef('');
  const followUpReadTimerRef = useRef<number | null>(null);
  const followUpTypingTimerRef = useRef<number | null>(null);
  const isOpenRef = useRef(open);
  isOpenRef.current = open;
  const messagesRef = useRef<ChatMessage[]>(messages);
  messagesRef.current = messages;

  const enabled = siteSettings.chatbotEnabled !== false;
  const voiceInputEnabled = siteSettings.voiceInputEnabled !== false;
  const requireMicPrePrompt = siteSettings.requireMicPrePrompt !== false;
  const siteTitle = siteSettings.siteTitle?.trim() || DEFAULT_SITE_SETTINGS.siteTitle || 'ScoreVault';
  const domain = siteSettings.domain?.trim() || DEFAULT_SITE_SETTINGS.domain || 'scorevault.in';
  const supportPhone =
    siteSettings.supportPhone?.trim() || DEFAULT_SITE_SETTINGS.supportPhone || '+91 98765 43210';
  const supportEmail =
    siteSettings.supportEmail?.trim() || DEFAULT_SITE_SETTINGS.supportEmail || 'support@scorevault.in';
  const supportHours =
    siteSettings.supportHours?.trim() ||
    DEFAULT_SITE_SETTINGS.supportHours ||
    'Mon–Sat, 9:00 AM – 8:00 PM IST';

  const firstName = useMemo(() => {
    const raw = profile?.displayName || user?.displayName || '';
    return raw.trim().split(/\s+/)[0] || '';
  }, [profile?.displayName, user?.displayName]);

  // Preloaded student queries ONLY (no preloaded answers — every tap goes straight to live AI)
  const preloadedQueries = useMemo(() => {
    const source =
      siteSettings.chatbotFaqs && siteSettings.chatbotFaqs.length > 0
        ? siteSettings.chatbotFaqs
        : DEFAULT_CHATBOT_FAQS;
    return source
      .filter((item) => item.isActive && item.question.trim().length > 0)
      .map((item) => ({ id: item.id, question: item.question.trim() }));
  }, [siteSettings.chatbotFaqs]);

  const activePlans = useMemo(() => passPlans.filter((p) => p.isActive), [passPlans]);

  const examContextSummary = useMemo(() => {
    const activeExams = exams.filter((e) => e.isActive);
    const publishedTests = tests.filter((t) => t.isPublished);
    return activeExams.slice(0, 25).map((e) => ({
      name: e.name,
      path: getFullExamPathLabel(activeExams, e.id),
      testCount: publishedTests.filter((t) => t.examId === e.id).length,
    }));
  }, [exams, tests]);

  // Scroll strictly inside the chat thread (never shifts main page scroll)
  useEffect(() => {
    if (!open) return;
    const container = scrollContainerRef.current;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [open, messages, isStreaming]);

  // Focus input cleanly when opening
  useEffect(() => {
    if (open) {
      window.setTimeout(() => inputRef.current?.focus(), 160);
    }
  }, [open]);

  // Auto-resize composer textarea
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 96)}px`;
  }, [input]);

  // Live recording timer + 45s safety cap
  useEffect(() => {
    if (voiceStatus !== 'recording' && voiceStatus !== 'listening') {
      setRecordingSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setRecordingSeconds((prev) => {
        if (prev >= 44) {
          if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
            mediaRecorderRef.current.stop();
          }
          if (recognitionRef.current) {
            try {
              recognitionRef.current.stop();
            } catch {
              // Ignore
            }
          }
          return 45;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [voiceStatus]);

  const clearPendingFollowUp = () => {
    if (followUpReadTimerRef.current !== null) {
      window.clearTimeout(followUpReadTimerRef.current);
      followUpReadTimerRef.current = null;
    }
    if (followUpTypingTimerRef.current !== null) {
      window.clearTimeout(followUpTypingTimerRef.current);
      followUpTypingTimerRef.current = null;
    }
  };

  // Cleanup all active streams/recorders/timers on unmount
  useEffect(() => {
    return () => {
      clearPendingFollowUp();
      abortRef.current?.abort();
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore
        }
      }
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  if (!enabled) return null;

  const stopActiveVoiceCapture = (discardOutput = false) => {
    if (discardOutput) {
      discardVoiceOutputRef.current = true;
      baseInputBeforeVoiceRef.current = '';
      finalSpeechTranscriptRef.current = '';
    }

    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      if (discardOutput) {
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
      }
      try {
        if (discardOutput && rec.abort) {
          rec.abort();
        } else {
          rec.stop();
        }
      } catch {
        // Ignore
      }
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      const recorder = mediaRecorderRef.current;
      if (discardOutput) {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        recorder.onerror = null;
        audioChunksRef.current = [];
        mediaRecorderRef.current = null;
        try {
          recorder.stop();
        } catch {
          // Ignore
        }
        mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        setVoiceStatus('idle');
        return;
      }
      try {
        recorder.stop();
      } catch {
        // Ignore
      }
      return; // onstop handler will transcribe & reset state
    }

    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    setVoiceStatus('idle');
  };

  // Universal fallback engine: MediaRecorder + Server-side Gemini Speech-to-Text
  const startAudioRecorderFallback = async () => {
    discardVoiceOutputRef.current = false;
    setVoiceError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceError('Microphone recording is not supported in this browser.');
      setVoiceStatus('idle');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const candidateTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
        'audio/ogg',
      ];
      const chosenMime =
        candidateTypes.find((t) => {
          try {
            return MediaRecorder.isTypeSupported(t);
          } catch {
            return false;
          }
        }) || '';

      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onerror = () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;
        setVoiceStatus('idle');
        setVoiceError('Could not capture audio. Please check your microphone and try again.');
      };

      recorder.onstop = async () => {
        const chunks = audioChunksRef.current;
        audioChunksRef.current = [];
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;

        if (chunks.length === 0) {
          setVoiceStatus('idle');
          return;
        }

        const mimeType = recorder.mimeType || chosenMime || 'audio/webm';
        const audioBlob = new Blob(chunks, { type: mimeType });
        if (audioBlob.size < 400) {
          setVoiceStatus('idle');
          setVoiceError('Recording was too short—tap the mic and speak clearly.');
          return;
        }

        setVoiceStatus('transcribing');
        try {
          const audioBase64 = await blobToBase64(audioBlob);
          const resp = await fetch('/api/speech/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64, mimeType }),
          });
          const data = (await resp.json()) as { transcript?: string; error?: string };
          if (!resp.ok) {
            throw new Error(data.error || 'Speech-to-text failed.');
          }
          const spoken = (data.transcript || '').trim();
          if (discardVoiceOutputRef.current) return;
          if (spoken) {
            setInput((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken));
            window.setTimeout(() => inputRef.current?.focus(), 60);
          } else {
            setVoiceError("I didn't catch any speech—tap the mic and try speaking a little closer.");
          }
        } catch (err) {
          setVoiceError(
            err instanceof Error ? err.message : 'Could not convert speech to text right now.'
          );
        } finally {
          setVoiceStatus('idle');
        }
      };

      recorder.start(250);
      setVoiceStatus('recording');
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setVoiceError(
          'Microphone permission was blocked. Please allow mic access in your browser bar and try again.'
        );
      } else if (name === 'NotFoundError') {
        setVoiceError('No microphone detected on this device.');
      } else {
        setVoiceError('Unable to access microphone right now. Please try again.');
      }
      setVoiceStatus('idle');
    }
  };

  // Start real-time Web Speech API capture (with Gemini STT fallback)
  const beginVoiceCapture = () => {
    discardVoiceOutputRef.current = false;
    setVoiceError(null);
    clearPendingFollowUp();

    const w = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechCtor = w.SpeechRecognition || w.webkitSpeechRecognition;

    if (!SpeechCtor || preferRecorderFallbackRef.current) {
      void startAudioRecorderFallback();
      return;
    }

    try {
      const rec = new SpeechCtor();
      rec.lang = 'en-IN';
      rec.interimResults = true;
      rec.continuous = true;
      rec.maxAlternatives = 1;

      baseInputBeforeVoiceRef.current = input.trim();
      finalSpeechTranscriptRef.current = '';

      rec.onresult = (event) => {
        if (discardVoiceOutputRef.current) return;
        let interim = '';
        let finalChunk = finalSpeechTranscriptRef.current;

        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const item = event.results[i];
          const text = item?.[0]?.transcript ?? '';
          if (item?.isFinal) {
            finalChunk = finalChunk ? `${finalChunk} ${text.trim()}` : text.trim();
          } else {
            interim += text;
          }
        }

        finalSpeechTranscriptRef.current = finalChunk;
        const combinedVoice = [finalChunk, interim.trim()].filter(Boolean).join(' ').trim();
        const combinedAll = [baseInputBeforeVoiceRef.current, combinedVoice]
          .filter(Boolean)
          .join(' ');
        setInput(combinedAll);
      };

      rec.onerror = (ev) => {
        const code = ev?.error || '';
        recognitionRef.current = null;
        if (code === 'not-allowed' || code === 'audio-capture') {
          setVoiceStatus('idle');
          setVoiceError(
            'Microphone access was blocked. Please allow mic permission in your browser bar and try again.'
          );
          return;
        }
        if (code === 'aborted' || code === 'no-speech') {
          setVoiceStatus('idle');
          if (code === 'no-speech' && !finalSpeechTranscriptRef.current) {
            setVoiceError("Didn't hear anything—tap the mic and speak clearly.");
          }
          return;
        }
        // Seamless fallback to MediaRecorder + Gemini Speech-to-Text when Web Speech network/service is blocked in iframe
        preferRecorderFallbackRef.current = true;
        void startAudioRecorderFallback();
      };

      rec.onend = () => {
        recognitionRef.current = null;
        setVoiceStatus((prev) => (prev === 'listening' ? 'idle' : prev));
        window.setTimeout(() => inputRef.current?.focus(), 60);
      };

      recognitionRef.current = rec;
      setVoiceStatus('listening');
      rec.start();
    } catch {
      preferRecorderFallbackRef.current = true;
      void startAudioRecorderFallback();
    }
  };

  // Contextual Just-In-Time Mic Gate: explain why before triggering native browser popup
  const handleToggleVoice = async () => {
    if (!voiceInputEnabled || voiceStatus === 'transcribing') return;
    if (voiceStatus === 'listening' || voiceStatus === 'recording') {
      stopActiveVoiceCapture();
      return;
    }

    const state = await queryMicrophoneState();
    setMicRuntimeState(state);

    if (state === 'unsupported') {
      setVoiceError('Microphone voice input is not supported in this browser.');
      return;
    }
    const savedChoice = getSavedPermissionChoice('microphone', user?.uid);
    if (state === 'denied') {
      setVoiceError(
        'Microphone is blocked in your browser. Enable it from the address bar or Device Permissions.'
      );
      return;
    }
    if (savedChoice === 'declined' && state !== 'granted') {
      setVoiceError(
        'Microphone is turned off in your saved preferences. You can enable it anytime in Device Permissions.'
      );
      return;
    }
    if (state === 'prompt' && requireMicPrePrompt && !hasAcknowledgedMicPrePrompt(user?.uid)) {
      setMicPromptOpen(true);
      return;
    }

    beginVoiceCapture();
  };

  const handleConfirmMicPrePrompt = () => {
    markMicPrePromptAcknowledged(user?.uid);
    setMicPromptOpen(false);
    beginVoiceCapture();
  };

  const handleDeclineMicPrePrompt = () => {
    savePermissionChoice('microphone', 'declined', user?.uid);
    setMicPromptOpen(false);
  };

  const stopStreaming = () => {
    clearPendingFollowUp();
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
    setMessages((prev) => prev.map((m) => (m.streaming ? { ...m, streaming: false } : m)));
  };

  // Give the student natural reading time before Rhea gently asks follow-up questions
  const scheduleDelayedFollowUp = (replyText: string, followUp: ParsedFollowUp, anchorBotId: string) => {
    clearPendingFollowUp();
    const wordCount = replyText.split(/\s+/).filter(Boolean).length;
    // Snappy reading pause (~0.9s to 1.8s) scaled to answer length
    const readingPauseMs = Math.min(1800, Math.max(900, Math.round(wordCount * 35)));

    followUpReadTimerRef.current = window.setTimeout(() => {
      followUpReadTimerRef.current = null;
      // Do not interrupt if the chat is closed, another message was sent, or the student started typing
      const latest = messagesRef.current[messagesRef.current.length - 1];
      if (!isOpenRef.current || !latest || latest.id !== anchorBotId) return;

      const typingId = `bf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setMessages((prev) => [
        ...prev,
        {
          id: typingId,
          sender: 'bot',
          text: '',
          createdAt: Date.now(),
          streaming: true,
          isFollowUp: true,
        },
      ]);

      // Snappy human typing beat (~250ms) before showing the crisp follow-up question
      followUpTypingTimerRef.current = window.setTimeout(() => {
        followUpTypingTimerRef.current = null;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === typingId
              ? {
                  ...m,
                  text: followUp.message,
                  streaming: false,
                  isFollowUp: true,
                  followUpOptions: followUp.options,
                  createdAt: Date.now(),
                }
              : m
          )
        );
      }, 250);
    }, readingPauseMs);
  };

  // Pure AI streaming conversation engine (NO preloaded answers)
  const sendToAi = async (userText: string, baseMessages?: ChatMessage[]) => {
    const trimmed = userText.trim();
    if (!trimmed || isStreaming) return;

    clearPendingFollowUp();
    stopActiveVoiceCapture(true);
    setShowQueriesTray(false);
    setVoiceError(null);

    const snapshot = baseMessages ?? messagesRef.current;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sender: 'user',
      text: trimmed,
      createdAt: Date.now(),
    };

    const botMsgId = `b_${Date.now() + 1}_${Math.random().toString(36).slice(2, 6)}`;
    const botPlaceholder: ChatMessage = {
      id: botMsgId,
      sender: 'bot',
      text: '',
      createdAt: Date.now(),
      streaming: true,
    };

    const nextHistory = [...snapshot, userMsg];
    setMessages([...nextHistory, botPlaceholder]);
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    const apiMessages = nextHistory
      .filter((m) => !m.isError && m.text.trim().length > 0)
      .slice(-8)
      .map((m) => ({
        role: m.sender === 'user' ? 'user' : 'model',
        text: m.text.replace(/\[\[SHOW_SUPPORT_CARD\]\]/g, '').trim(),
      }));

    let streamRafId: number | null = null;
    const cancelStreamRaf = () => {
      if (streamRafId !== null) {
        window.cancelAnimationFrame(streamRafId);
        streamRafId = null;
      }
    };

    try {
      const response = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          messages: apiMessages,
          context: {
            siteTitle,
            domain,
            supportPhone,
            supportEmail,
            supportHours,
            userName: firstName || undefined,
            hasActivePass: hasActivePass(profile),
            passDaysLeft: getDaysRemaining(profile),
            plans: activePlans.slice(0, 8).map((p) => ({
              name: p.name,
              priceInr: p.priceInr,
              durationDays: p.durationDays,
            })),
            exams: examContextSummary.slice(0, 12),
          },
        }),
      });

      const contentType = response.headers.get('content-type') || '';

      if (!response.ok || !response.body || !contentType.includes('text/event-stream')) {
        let errText = 'Could not connect right now.';
        try {
          const errJson = (await response.json()) as { error?: string };
          if (errJson.error) errText = errJson.error;
        } catch {
          // Keep default error text
        }
        throw new Error(errText);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accumulated = '';

      const flushAccumulatedToUi = () => {
        streamRafId = null;
        const wantsSupportCard = accumulated.includes(SUPPORT_CARD_TOKEN);
        const visibleText = sanitizeStreamingText(accumulated);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === botMsgId
              ? { ...m, text: visibleText, showContactCard: wantsSupportCard }
              : m
          )
        );
      };

      const processSseLine = (rawLine: string) => {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) return;
        const payloadStr = line.slice(5).trim();
        if (!payloadStr) return;

        let parsed: { delta?: string; done?: boolean; error?: string };
        try {
          parsed = JSON.parse(payloadStr) as { delta?: string; done?: boolean; error?: string };
        } catch {
          return;
        }

        if (parsed.error) {
          throw new Error(parsed.error);
        }
        if (parsed.delta) {
          accumulated += parsed.delta;
          if (streamRafId === null) {
            streamRafId = window.requestAnimationFrame(flushAccumulatedToUi);
          }
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          buffer += decoder.decode();
          break;
        }
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? '';
        for (const rawLine of lines) {
          processSseLine(rawLine);
        }
      }

      if (buffer.trim()) {
        for (const tail of buffer.split(/\r?\n/)) {
          processSseLine(tail);
        }
      }

      cancelStreamRaf();

      const finalWantsCard = accumulated.includes(SUPPORT_CARD_TOKEN);
      const parsedFollowUp = !finalWantsCard ? parseFollowUpTag(accumulated) : null;
      const finalClean = sanitizeStreamingText(accumulated).trim();

      if (!finalClean) {
        throw new Error('No reply received.');
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === botMsgId
            ? {
                ...m,
                text: finalClean,
                streaming: false,
                showContactCard: finalWantsCard,
              }
            : m
        )
      );

      if (parsedFollowUp) {
        scheduleDelayedFollowUp(finalClean, parsedFollowUp, botMsgId);
      }
    } catch (err) {
      cancelStreamRaf();
      if ((err as Error).name === 'AbortError') return;
      const errMsg = err instanceof Error ? err.message : 'Something interrupted the connection.';
      setMessages((prev) =>
        prev.map((m) =>
          m.id === botMsgId
            ? {
                ...m,
                text: `I'm really sorry—I hit a quick connection snag (${errMsg}). You can tap Retry, or reach our support team directly below if you need urgent help.`,
                streaming: false,
                isError: true,
                retryPrompt: trimmed,
                showContactCard: true,
              }
            : m
        )
      );
    } finally {
      cancelStreamRaf();
      abortRef.current = null;
      setIsStreaming(false);
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;
    stopActiveVoiceCapture(true);
    setInput('');
    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
    }
    void sendToAi(trimmed);
  };

  const handlePreloadedQueryClick = (query: string) => {
    if (isStreaming) return;
    stopActiveVoiceCapture(true);
    setInput('');
    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
    }
    void sendToAi(query);
  };

  const handleRetryMessage = (errorMsgId: string, prompt: string) => {
    if (isStreaming) return;
    const withoutErrorPair = messagesRef.current.filter((m) => m.id !== errorMsgId);
    if (
      withoutErrorPair.length > 0 &&
      withoutErrorPair[withoutErrorPair.length - 1].sender === 'user' &&
      withoutErrorPair[withoutErrorPair.length - 1].text === prompt
    ) {
      withoutErrorPair.pop();
    }
    void sendToAi(prompt, withoutErrorPair);
  };

  const handleRegenerateLast = () => {
    if (isStreaming) return;
    clearPendingFollowUp();
    const current = [...messagesRef.current];
    // Drop trailing follow-up bubble(s) plus the primary bot reply
    while (current.length > 0 && current[current.length - 1].sender === 'bot') {
      current.pop();
    }
    const prevUser = current[current.length - 1];
    if (!prevUser || prevUser.sender !== 'user') return;
    const prompt = prevUser.text;
    current.pop();
    void sendToAi(prompt, current);
  };

  // Escalate cleanly through the live AI only when the student indicates their issue is still not solved
  const handleStillNotSolved = () => {
    if (isStreaming) return;
    void sendToAi(
      'My issue is still not solved. Could you please share your customer support contact details so I can reach your team?'
    );
  };

  const handleResetChat = () => {
    clearPendingFollowUp();
    abortRef.current?.abort();
    stopActiveVoiceCapture(true);
    setInput('');
    setIsStreaming(false);
    setShowQueriesTray(false);
    setVoiceError(null);
    setMessages([]);
  };

  const handleCopyPhone = async () => {
    try {
      await navigator.clipboard.writeText(supportPhone);
      setCopiedPhone(true);
      window.setTimeout(() => setCopiedPhone(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyMessage = async (msgId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(sanitizeStreamingText(text).trim());
      setCopiedMsgId(msgId);
      window.setTimeout(() => setCopiedMsgId(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const cleanTelHref = `tel:${supportPhone.replace(/[^+\d]/g, '')}`;
  const lastMessage = messages[messages.length - 1];
  const isVoiceActive = voiceStatus === 'listening' || voiceStatus === 'recording';

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-40 print:hidden">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className={`mb-3 bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden transition-[width,height] duration-200 max-h-[calc(100dvh-6.25rem)] ${
              expanded
                ? 'w-[calc(100vw-2rem)] sm:w-[520px] h-[640px]'
                : 'w-[calc(100vw-2rem)] sm:w-[400px] h-[560px]'
            }`}
            role="dialog"
            aria-label="AI Assistant Chat"
          >
            {/* Header */}
            <div className="px-4 py-3.5 bg-[#0F172A] text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="relative shrink-0">
                  <span className="w-9 h-9 rounded-full bg-[#1D4ED8] flex items-center justify-center font-display text-sm font-bold text-white">
                    R
                  </span>
                  <span
                    className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[#10B981] ring-2 ring-[#0F172A]"
                    aria-hidden="true"
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate">Rhea · {siteTitle}</p>
                  <p className="text-[11px] text-slate-300 truncate">
                    {isStreaming
                      ? 'Typing...'
                      : isVoiceActive
                      ? 'Listening to your voice...'
                      : voiceStatus === 'transcribing'
                      ? 'Converting speech to text...'
                      : 'AI Course & App Support'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {onOpenPermissions && (
                  <button
                    type="button"
                    onClick={onOpenPermissions}
                    title="Device permissions"
                    aria-label="Manage device permissions"
                    className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setExpanded((e) => !e)}
                  title={expanded ? 'Compact view' : 'Expand chat window'}
                  className="hidden sm:inline-flex p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
                >
                  {expanded ? (
                    <Minimize2 className="w-3.5 h-3.5" />
                  ) : (
                    <Maximize2 className="w-3.5 h-3.5" />
                  )}
                </button>
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={handleResetChat}
                    title="Start fresh chat"
                    className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  title="Close chat"
                  className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Messages Thread */}
            <div
              ref={scrollContainerRef}
              className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#F8FAFC]"
            >
              {messages.length === 0 ? (
                <div className="min-h-full flex flex-col justify-between gap-5 py-2">
                  <div className="flex flex-col items-center text-center px-3 pt-4 space-y-2.5">
                    <div className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center text-[#1D4ED8]">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div className="space-y-1 max-w-xs">
                      <h3 className="text-base font-bold text-slate-900">
                        {firstName ? `Hey ${firstName}, I'm Rhea` : "Hey, I'm Rhea"}
                      </h3>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        Type, tap the mic to speak, or pick a quick query below—I&apos;ll answer
                        everything live.
                      </p>
                    </div>
                  </div>

                  {/* Preloaded Queries (Queries ONLY — every tap sends to live AI) */}
                  {preloadedQueries.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                        Quick Queries
                      </p>
                      <div className="grid grid-cols-1 gap-1.5">
                        {preloadedQueries.slice(0, 6).map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handlePreloadedQueryClick(item.question)}
                            disabled={isStreaming}
                            className="w-full text-left px-3 py-2.5 bg-white hover:bg-blue-50/70 border border-slate-200 hover:border-[#1D4ED8]/40 rounded-xl text-xs font-medium text-slate-700 hover:text-[#1D4ED8] flex items-center justify-between gap-2 transition-colors cursor-pointer group"
                          >
                            <span className="leading-snug">{item.question}</span>
                            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#1D4ED8] shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                messages.map((msg) => {
                  const isUser = msg.sender === 'user';
                  const showTypingDots = msg.streaming && !msg.text;
                  const isLatestBotReply = !isUser && !msg.streaming && msg.id === lastMessage?.id;

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} gap-1.5`}
                    >
                      <div
                        className={`max-w-[89%] px-3.5 py-2.5 rounded-2xl text-xs sm:text-[13px] leading-relaxed ${
                          isUser
                            ? 'bg-[#1D4ED8] text-white rounded-br-sm whitespace-pre-line'
                            : msg.isError
                            ? 'bg-red-50/80 border border-red-200 text-slate-800 rounded-bl-sm'
                            : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                        }`}
                      >
                        {showTypingDots ? (
                          <div className="flex items-center gap-1.5 py-1 px-0.5" aria-label="Typing">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.25s]" />
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.12s]" />
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" />
                          </div>
                        ) : isUser ? (
                          msg.text
                        ) : (
                          <FormattedBotText text={msg.text} />
                        )}
                      </div>

                      {/* Timestamp + Copy + Regenerate / Retry */}
                      {!msg.streaming && (
                        <div className="flex items-center gap-2.5 px-1 text-[10px] text-slate-400">
                          <span>{formatTimeShort(msg.createdAt)}</span>
                          {!isUser && !msg.isError && (
                            <button
                              type="button"
                              onClick={() => void handleCopyMessage(msg.id, msg.text)}
                              className="inline-flex items-center gap-0.5 hover:text-slate-700 cursor-pointer"
                              title="Copy reply"
                            >
                              {copiedMsgId === msg.id ? (
                                <>
                                  <Check className="w-2.5 h-2.5 text-[#059669]" />
                                  <span className="text-[#059669]">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-2.5 h-2.5" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          )}
                          {isLatestBotReply && !msg.isError && !isStreaming && (
                            <button
                              type="button"
                              onClick={handleRegenerateLast}
                              className="inline-flex items-center gap-0.5 hover:text-slate-700 cursor-pointer"
                              title="Regenerate reply"
                            >
                              <RefreshCw className="w-2.5 h-2.5" />
                              <span>Regenerate</span>
                            </button>
                          )}
                          {msg.isError && msg.retryPrompt && !isStreaming && (
                            <button
                              type="button"
                              onClick={() => handleRetryMessage(msg.id, msg.retryPrompt!)}
                              className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                            >
                              <RefreshCw className="w-2.5 h-2.5" />
                              <span>Retry</span>
                            </button>
                          )}
                        </div>
                      )}

                      {/* Follow-up quick-reply questions (shown cleanly under Rhea's delayed follow-up bubble) */}
                      {isLatestBotReply &&
                        msg.followUpOptions &&
                        msg.followUpOptions.length > 0 &&
                        !isStreaming && (
                          <div className="flex flex-col items-start gap-1.5 w-full max-w-[92%] pt-0.5">
                            {msg.followUpOptions.map((option, idx) => (
                              <button
                                key={`${msg.id}_fu_${idx}`}
                                type="button"
                                onClick={() => handlePreloadedQueryClick(option)}
                                className="text-left px-3 py-1.5 bg-white hover:bg-blue-50 border border-slate-200 hover:border-[#1D4ED8]/40 rounded-xl text-[11.5px] font-medium text-slate-700 hover:text-[#1D4ED8] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                              >
                                <span>{option}</span>
                                <ArrowUpRight className="w-3 h-3 text-slate-400 shrink-0" />
                              </button>
                            ))}
                          </div>
                        )}

                      {/* Subtle "Still not solved?" escalation button ONLY on latest AI reply if contact details haven't been shown yet */}
                      {isLatestBotReply && !msg.showContactCard && !msg.isError && !isStreaming && (
                        <button
                          type="button"
                          onClick={handleStillNotSolved}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-slate-500 hover:text-[#1D4ED8] bg-white hover:bg-blue-50/70 border border-slate-200 hover:border-blue-200 rounded-lg transition-colors cursor-pointer"
                        >
                          <Headphones className="w-3 h-3" />
                          Still not solved? Get our support details
                        </button>
                      )}

                      {/* Customer Service Contact Card (Shown ONLY when issue is still not solved or escalated by AI) */}
                      {msg.showContactCard && !msg.streaming && (
                        <div className="w-full max-w-[95%] bg-white border border-[#1D4ED8]/30 rounded-xl p-3.5 space-y-2.5">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-[#1D4ED8] inline-flex items-center gap-1.5">
                            <Headphones className="w-3.5 h-3.5" />
                            Direct Customer Support
                          </p>

                          <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                            <a
                              href={cleanTelHref}
                              className="inline-flex items-center gap-2 text-sm font-mono font-bold text-slate-900 hover:text-[#1D4ED8]"
                            >
                              <Phone className="w-4 h-4 text-[#059669]" />
                              {supportPhone}
                            </a>
                            <button
                              type="button"
                              onClick={() => void handleCopyPhone()}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-md cursor-pointer"
                            >
                              {copiedPhone ? (
                                <>
                                  <Check className="w-3 h-3 text-[#059669]" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  Copy
                                </>
                              )}
                            </button>
                          </div>

                          <div className="space-y-1 text-[11px] text-slate-600">
                            {supportEmail && (
                              <p className="flex items-center gap-1.5">
                                <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <a
                                  href={`mailto:${supportEmail}`}
                                  className="hover:text-[#1D4ED8] underline-offset-2 hover:underline"
                                >
                                  {supportEmail}
                                </a>
                              </p>
                            )}
                            {supportHours && (
                              <p className="flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span>{supportHours}</span>
                              </p>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Optional Mid-Chat Quick Queries Drawer */}
            <AnimatePresence>
              {showQueriesTray && messages.length > 0 && preloadedQueries.length > 0 && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  className="border-t border-slate-200 bg-slate-50 overflow-hidden shrink-0"
                >
                  <div className="p-2.5 max-h-40 overflow-y-auto space-y-1.5">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Quick Queries
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowQueriesTray(false)}
                        className="text-[11px] text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                    {preloadedQueries.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handlePreloadedQueryClick(item.question)}
                        disabled={isStreaming}
                        className="w-full text-left px-2.5 py-2 bg-white hover:bg-blue-50/70 border border-slate-200 hover:border-[#1D4ED8]/40 rounded-lg text-[11px] font-medium text-slate-700 hover:text-[#1D4ED8] flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="truncate">{item.question}</span>
                        <ArrowUpRight className="w-3 h-3 shrink-0 text-slate-400" />
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Voice Recording / Transcribing / Error Live Status Bar */}
            {(isVoiceActive || voiceStatus === 'transcribing' || voiceError) && (
              <div
                className={`px-3.5 py-2 border-t text-[11px] flex items-center justify-between gap-2 shrink-0 ${
                  voiceError
                    ? 'bg-red-50 border-red-200 text-[#DC2626]'
                    : voiceStatus === 'transcribing'
                    ? 'bg-blue-50 border-blue-200 text-[#1D4ED8]'
                    : 'bg-red-50/80 border-red-200 text-slate-800'
                }`}
              >
                {voiceError ? (
                  <>
                    <span className="leading-snug">{voiceError}</span>
                    <button
                      type="button"
                      onClick={() => setVoiceError(null)}
                      className="text-red-500 hover:text-red-700 shrink-0 cursor-pointer"
                      aria-label="Dismiss voice error"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : voiceStatus === 'transcribing' ? (
                  <span className="inline-flex items-center gap-2 font-medium">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Converting speech to text...
                  </span>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-2 font-medium">
                      <span className="w-2 h-2 rounded-full bg-[#DC2626] animate-pulse" />
                      <span>
                        {voiceStatus === 'listening'
                          ? 'Listening live...'
                          : 'Recording voice...'}
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">
                        {formatRecordingSeconds(recordingSeconds)}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => stopActiveVoiceCapture(false)}
                      className="px-2 py-0.5 text-[11px] font-semibold text-white bg-[#DC2626] hover:bg-red-700 rounded-md cursor-pointer"
                    >
                      {voiceStatus === 'recording' ? 'Convert' : 'Done'}
                    </button>
                  </>
                )}
              </div>
            )}

            {/* Composer with Always-Active Mic Speech-to-Text + Mid-Chat Quick Queries Toggle */}
            <div className="bg-white border-t border-slate-200 shrink-0">
              {messages.length > 0 && preloadedQueries.length > 0 && (
                <div className="px-3 pt-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setShowQueriesTray((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-[#1D4ED8] cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Quick Queries</span>
                    <ChevronDown
                      className={`w-3 h-3 transition-transform ${
                        showQueriesTray ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  <span className="text-[10px] text-slate-400">Tap mic to speak</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="p-3 flex items-end gap-2">
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={input}
                  onChange={(e) => {
                    if (e.target.value.trim().length > 0) {
                      clearPendingFollowUp();
                    }
                    setInput(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSubmit();
                    }
                  }}
                  placeholder={
                    isVoiceActive
                      ? 'Speak naturally...'
                      : voiceStatus === 'transcribing'
                      ? 'Converting your speech...'
                      : 'Message Rhea or tap mic to speak...'
                  }
                  className="flex-1 min-w-0 max-h-24 px-3.5 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#1D4ED8] resize-none leading-snug"
                />

                {/* Contextual Speech-to-Text Mic Button (Just-In-Time Permission) */}
                {voiceInputEnabled && (
                  <button
                    type="button"
                    onClick={() => void handleToggleVoice()}
                    disabled={isStreaming || voiceStatus === 'transcribing'}
                    title={
                      isVoiceActive
                        ? 'Stop voice input'
                        : voiceStatus === 'transcribing'
                        ? 'Converting speech to text...'
                        : 'Speak to type (Speech-to-Text)'
                    }
                    className={`p-2.5 rounded-xl border transition-colors cursor-pointer shrink-0 disabled:opacity-50 ${
                      isVoiceActive
                        ? 'bg-red-50 border-red-300 text-[#DC2626] ring-2 ring-red-200'
                        : voiceStatus === 'transcribing'
                        ? 'bg-blue-50 border-blue-200 text-[#1D4ED8]'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-[#1D4ED8] hover:border-blue-200'
                    }`}
                    aria-label={isVoiceActive ? 'Stop voice input' : 'Start speech to text'}
                  >
                    {voiceStatus === 'transcribing' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : isVoiceActive ? (
                      <MicOff className="w-4 h-4" />
                    ) : (
                      <Mic className="w-4 h-4" />
                    )}
                  </button>
                )}

                {isStreaming ? (
                  <button
                    type="button"
                    onClick={stopStreaming}
                    title="Stop generating"
                    className="p-2.5 text-white bg-slate-800 hover:bg-slate-900 rounded-xl transition-colors cursor-pointer shrink-0"
                    aria-label="Stop response"
                  >
                    <Square className="w-4 h-4 fill-current" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!input.trim() || voiceStatus === 'transcribing'}
                    className="p-2.5 text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-300 rounded-xl transition-colors cursor-pointer shrink-0"
                    aria-label="Send message"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                )}
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Launcher Button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="ml-auto flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-full shadow-lg transition-colors cursor-pointer whitespace-nowrap"
        aria-expanded={open}
        aria-label={open ? 'Close AI Chat' : 'Open AI Chat'}
      >
        {open ? (
          <>
            <X className="w-4 h-4" />
            <span>Close Chat</span>
          </>
        ) : (
          <>
            <MessageCircle className="w-4 h-4" />
            <span>Chat with Rhea</span>
          </>
        )}
      </button>
      {/* Contextual Just-In-Time Microphone Permission Pre-Prompt */}
      <PermissionPromptModal
        open={micPromptOpen}
        micState={micRuntimeState}
        onAllow={handleConfirmMicPrePrompt}
        onDecline={handleDeclineMicPrePrompt}
        onClose={() => setMicPromptOpen(false)}
        onOpenCenter={onOpenPermissions}
      />
    </div>
  );
}
