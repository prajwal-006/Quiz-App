import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express, { type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load Firebase projectId (verifyIdToken requires NO IAM and works on Starter Tier)
const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as {
  projectId: string;
};

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const PORT = Number(process.env.PORT) || 3000;

function isRazorpayConfigured(): boolean {
  return Boolean(
    process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim()
  );
}

function timingSafeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function verifyOptionalBearer(
  req: Request
): Promise<{ uid: string; email?: string; emailVerified?: boolean } | null> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  if (!token) return null;
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    return {
      uid: decoded.uid,
      email: decoded.email,
      emailVerified: decoded.email_verified,
    };
  } catch {
    return null;
  }
}

interface StoredQuestionKey {
  id: string;
  topic: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

interface ExamSessionRecord {
  sessionId: string;
  testId: string;
  positiveMarks: number;
  negativeMarks: number;
  benchmarkAvgScore: number;
  benchmarkTopperScore: number;
  questions: StoredQuestionKey[];
  createdAt: number;
}

const examSessions = new Map<string, ExamSessionRecord>();
const verifiedWebhookPayments = new Map<
  string,
  { orderId: string; paymentId: string; planId?: string; verifiedAt: number }
>();

const SESSION_TTL_MS = 4 * 60 * 60 * 1000;

function pruneExpiredSessions() {
  const now = Date.now();
  for (const [key, value] of examSessions.entries()) {
    if (now - value.createdAt > SESSION_TTL_MS) {
      examSessions.delete(key);
    }
  }
  if (examSessions.size > 1000) {
    const oldestKey = examSessions.keys().next().value;
    if (oldestKey) examSessions.delete(oldestKey);
  }
}

function buildRevisionAdvice(topic: string, accuracyPct: number): string {
  if (accuracyPct === 0) {
    return `Start with foundational notes on ${topic}, then drill 10–15 untimed practice questions before re-testing.`;
  }
  if (accuracyPct < 35) {
    return `Conceptual gaps detected in ${topic}. Review explanations from missed questions and isolate error patterns.`;
  }
  return `You are close to proficiency in ${topic}. Focus on eliminating negative-marking guesses and revising edge cases.`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // ---------------------------------------------------------------------------
  // 1. Razorpay Raw-Body Webhook (MUST be mounted BEFORE express.json())
  // ---------------------------------------------------------------------------
  app.post(
    '/api/webhooks/razorpay',
    express.raw({ type: 'application/json', limit: '1mb' }),
    (req: Request, res: Response) => {
      const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
      if (!webhookSecret) {
        res.status(503).json({ error: 'Razorpay webhook secret is not configured.' });
        return;
      }

      const signature = req.headers['x-razorpay-signature'];
      if (typeof signature !== 'string' || !signature) {
        res.status(400).json({ error: 'Missing x-razorpay-signature header.' });
        return;
      }

      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(String(req.body || ''));
      const expected = crypto
        .createHmac('sha256', webhookSecret)
        .update(rawBody)
        .digest('hex');

      if (!timingSafeHexEqual(expected, signature)) {
        res.status(401).json({ error: 'Invalid webhook signature.' });
        return;
      }

      try {
        const payload = JSON.parse(rawBody.toString('utf8')) as {
          event?: string;
          payload?: {
            payment?: {
              entity?: {
                id?: string;
                order_id?: string;
                notes?: { planId?: string };
              };
            };
          };
        };

        const eventName = payload.event ?? 'unknown';
        const entity = payload.payload?.payment?.entity;
        if (
          (eventName === 'payment.captured' || eventName === 'order.paid') &&
          entity?.order_id &&
          entity?.id
        ) {
          verifiedWebhookPayments.set(entity.order_id, {
            orderId: entity.order_id,
            paymentId: entity.id,
            planId: entity.notes?.planId,
            verifiedAt: Date.now(),
          });
        }

        res.status(200).json({ received: true, verified: true, event: eventName });
      } catch {
        res.status(400).json({ error: 'Malformed webhook payload.' });
      }
    }
  );

  app.use(express.json({ limit: '2mb' }));

  // ---------------------------------------------------------------------------
  // 2. Payment Config, Razorpay Order Creation & Cryptographic Verification
  // ---------------------------------------------------------------------------
  app.get('/api/payments/config', (_req: Request, res: Response) => {
    const configured = isRazorpayConfigured();
    res.json({
      razorpayConfigured: configured,
      keyId: configured ? process.env.RAZORPAY_KEY_ID?.trim() : null,
    });
  });

  app.post('/api/payments/create-order', async (req: Request, res: Response) => {
    const user = await verifyOptionalBearer(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required to create an order.' });
      return;
    }

    const { planId, planName, priceInr, durationDays } = req.body as {
      planId?: string;
      planName?: string;
      priceInr?: number;
      durationDays?: number;
    };

    if (
      typeof planId !== 'string' ||
      planId.length < 1 ||
      planId.length > 128 ||
      typeof planName !== 'string' ||
      typeof priceInr !== 'number' ||
      !Number.isInteger(priceInr) ||
      priceInr < 1 ||
      priceInr > 100000 ||
      typeof durationDays !== 'number' ||
      !Number.isInteger(durationDays) ||
      durationDays < 1 ||
      durationDays > 3650
    ) {
      res.status(400).json({ error: 'Invalid pass plan parameters.' });
      return;
    }

    const amountPaise = priceInr * 100;
    const receipt = `prashna_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

    if (!isRazorpayConfigured()) {
      res.json({
        mode: 'demo',
        orderId: `demo_order_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
        amount: amountPaise,
        currency: 'INR',
        keyId: null,
        planId,
        planName,
      });
      return;
    }

    try {
      const keyId = process.env.RAZORPAY_KEY_ID!.trim();
      const keySecret = process.env.RAZORPAY_KEY_SECRET!.trim();
      const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

      const rzpResponse = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${authHeader}`,
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt,
          notes: {
            planId,
            planName: planName.slice(0, 80),
            durationDays: String(durationDays),
            userId: user.uid,
          },
        }),
      });

      if (!rzpResponse.ok) {
        const text = await rzpResponse.text();
        res.status(502).json({ error: `Razorpay order creation failed: ${text.slice(0, 200)}` });
        return;
      }

      const order = (await rzpResponse.json()) as {
        id: string;
        amount: number;
        currency: string;
      };

      res.json({
        mode: 'razorpay',
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        keyId,
        planId,
        planName,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to reach Razorpay Orders API.',
      });
    }
  });

  app.post('/api/payments/verify', async (req: Request, res: Response) => {
    const user = await verifyOptionalBearer(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required to verify payment.' });
      return;
    }

    const { mode, orderId, paymentId, signature } = req.body as {
      mode?: 'razorpay' | 'demo';
      orderId?: string;
      paymentId?: string;
      signature?: string;
    };

    if (typeof orderId !== 'string' || orderId.length < 3 || orderId.length > 128) {
      res.status(400).json({ error: 'Invalid order ID.' });
      return;
    }

    if (mode === 'demo') {
      if (isRazorpayConfigured()) {
        res.status(403).json({ error: 'Demo checkout is disabled when live Razorpay is active.' });
        return;
      }
      res.json({
        verified: true,
        provider: 'demo',
        orderId,
        paymentId: `demo_pay_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      });
      return;
    }

    if (
      !isRazorpayConfigured() ||
      typeof paymentId !== 'string' ||
      typeof signature !== 'string'
    ) {
      res.status(400).json({ error: 'Missing Razorpay verification parameters.' });
      return;
    }

    const keySecret = process.env.RAZORPAY_KEY_SECRET!.trim();
    const expectedSig = crypto
      .createHmac('sha256', keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    if (!timingSafeHexEqual(expectedSig, signature)) {
      res.status(400).json({ error: 'Payment signature verification failed.' });
      return;
    }

    res.json({
      verified: true,
      provider: 'razorpay',
      orderId,
      paymentId,
      webhookConfirmed: verifiedWebhookPayments.has(orderId),
    });
  });

  // ---------------------------------------------------------------------------
  // 3. Server-Side Exam Session Preparation (Strips correctIndex) & Grading
  // ---------------------------------------------------------------------------
  app.post('/api/exam/prepare', async (req: Request, res: Response) => {
    pruneExpiredSessions();

    const {
      testId,
      positiveMarks,
      negativeMarks,
      benchmarkAvgScore,
      benchmarkTopperScore,
      questions,
    } = req.body as {
      testId?: string;
      positiveMarks?: number;
      negativeMarks?: number;
      benchmarkAvgScore?: number;
      benchmarkTopperScore?: number;
      questions?: StoredQuestionKey[];
    };

    if (typeof testId !== 'string' || !Array.isArray(questions) || questions.length === 0) {
      res.status(400).json({ error: 'Invalid test payload.' });
      return;
    }

    const sessionId = `sess_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
    const normalized: StoredQuestionKey[] = questions.slice(0, 500).map((q) => ({
      id: String(q.id),
      topic: String(q.topic || 'General'),
      prompt: String(q.prompt || ''),
      options: [
        String(q.options?.[0] ?? ''),
        String(q.options?.[1] ?? ''),
        String(q.options?.[2] ?? ''),
        String(q.options?.[3] ?? ''),
      ],
      correctIndex: Math.max(0, Math.min(3, Math.floor(Number(q.correctIndex) || 0))),
      explanation: String(q.explanation || ''),
    }));

    examSessions.set(sessionId, {
      sessionId,
      testId,
      positiveMarks: Number(positiveMarks) > 0 ? Number(positiveMarks) : 2,
      negativeMarks: Number(negativeMarks) >= 0 ? Number(negativeMarks) : 0,
      benchmarkAvgScore: Number(benchmarkAvgScore) >= 0 ? Number(benchmarkAvgScore) : 0,
      benchmarkTopperScore: Number(benchmarkTopperScore) >= 0 ? Number(benchmarkTopperScore) : 0,
      questions: normalized,
      createdAt: Date.now(),
    });

    // Strip correctIndex and explanation before sending to the exam runner
    const sanitizedQuestions = normalized.map(({ id, topic, prompt, options }) => ({
      id,
      topic,
      prompt,
      options,
    }));

    res.json({ sessionId, questions: sanitizedQuestions });
  });

  app.post('/api/exam/grade', async (req: Request, res: Response) => {
    const {
      sessionId,
      answers,
      durationSeconds,
      peerScores,
      fallbackConfig,
    } = req.body as {
      sessionId?: string;
      answers?: Record<string, number>;
      durationSeconds?: number;
      peerScores?: number[];
      fallbackConfig?: {
        testId: string;
        positiveMarks: number;
        negativeMarks: number;
        benchmarkAvgScore: number;
        benchmarkTopperScore: number;
        questions: StoredQuestionKey[];
      };
    };

    const session =
      (typeof sessionId === 'string' ? examSessions.get(sessionId) : undefined) ??
      (fallbackConfig
        ? {
            sessionId: 'fallback',
            testId: fallbackConfig.testId,
            positiveMarks: Number(fallbackConfig.positiveMarks) || 2,
            negativeMarks: Number(fallbackConfig.negativeMarks) || 0,
            benchmarkAvgScore: Number(fallbackConfig.benchmarkAvgScore) || 0,
            benchmarkTopperScore: Number(fallbackConfig.benchmarkTopperScore) || 0,
            questions: fallbackConfig.questions || [],
            createdAt: Date.now(),
          }
        : undefined);

    if (!session || session.questions.length === 0) {
      res.status(404).json({ error: 'Exam session expired or not found.' });
      return;
    }

    const answerMap = answers && typeof answers === 'object' ? answers : {};
    let correctCount = 0;
    let incorrectCount = 0;
    let skippedCount = 0;

    const topicAccumulator = new Map<
      string,
      { topic: string; total: number; correct: number; incorrect: number; skipped: number }
    >();

    const detailedSolutions = session.questions.map((q) => {
      const selected =
        typeof answerMap[q.id] === 'number' && answerMap[q.id] >= 0 && answerMap[q.id] <= 3
          ? answerMap[q.id]
          : null;

      let outcome: 'correct' | 'incorrect' | 'skipped' = 'skipped';
      if (selected === null) {
        skippedCount += 1;
      } else if (selected === q.correctIndex) {
        correctCount += 1;
        outcome = 'correct';
      } else {
        incorrectCount += 1;
        outcome = 'incorrect';
      }

      const t = topicAccumulator.get(q.topic) ?? {
        topic: q.topic,
        total: 0,
        correct: 0,
        incorrect: 0,
        skipped: 0,
      };
      t.total += 1;
      if (outcome === 'correct') t.correct += 1;
      else if (outcome === 'incorrect') t.incorrect += 1;
      else t.skipped += 1;
      topicAccumulator.set(q.topic, t);

      return {
        id: q.id,
        topic: q.topic,
        prompt: q.prompt,
        options: q.options,
        selectedOption: selected,
        correctIndex: q.correctIndex,
        explanation: q.explanation,
        outcome,
      };
    });

    const maxScore = Number((session.questions.length * session.positiveMarks).toFixed(2));
    const rawScore =
      correctCount * session.positiveMarks - incorrectCount * session.negativeMarks;
    const finalScore = Number(rawScore.toFixed(2));
    const attemptedCount = correctCount + incorrectCount;
    const accuracyPct =
      attemptedCount > 0 ? Number(((correctCount / attemptedCount) * 100).toFixed(1)) : 0;

    const topicPerformance = Array.from(topicAccumulator.values()).map((entry) => {
      const pct = entry.total > 0 ? Math.round((entry.correct / entry.total) * 100) : 0;
      return {
        ...entry,
        accuracyPct: pct,
      };
    });

    const weakAreas = topicPerformance
      .filter((t) => t.accuracyPct < 50)
      .sort((a, b) => a.accuracyPct - b.accuracyPct)
      .map((t) => ({
        topic: t.topic,
        accuracyPct: t.accuracyPct,
        correct: t.correct,
        total: t.total,
        advice: buildRevisionAdvice(t.topic, t.accuracyPct),
      }));

    // Score Comparison & Percentile (live peer scores if >= 5 attempts, else seeded benchmarks)
    const cleanPeers = Array.isArray(peerScores)
      ? peerScores.filter((n) => typeof n === 'number' && Number.isFinite(n))
      : [];
    const usesLiveBenchmarks = cleanPeers.length >= 5;

    let averageScore: number;
    let topperScore: number;
    let percentile: number;
    let rank: number;
    let totalCandidates: number;

    if (usesLiveBenchmarks) {
      const combined = [...cleanPeers, finalScore];
      averageScore = Number(
        (combined.reduce((a, b) => a + b, 0) / combined.length).toFixed(2)
      );
      topperScore = Number(Math.max(...combined).toFixed(2));
      const strictlyHigher = cleanPeers.filter((s) => s > finalScore).length;
      const lowerOrEqual = combined.filter((s) => s <= finalScore).length;
      rank = strictlyHigher + 1;
      totalCandidates = combined.length;
      percentile = Number(((lowerOrEqual / combined.length) * 100).toFixed(1));
    } else {
      averageScore =
        session.benchmarkAvgScore > 0
          ? Number(session.benchmarkAvgScore.toFixed(2))
          : Number((maxScore * 0.56).toFixed(2));
      topperScore = Math.max(
        finalScore,
        session.benchmarkTopperScore > 0
          ? Number(session.benchmarkTopperScore.toFixed(2))
          : Number((maxScore * 0.92).toFixed(2))
      );
      totalCandidates = 120 + cleanPeers.length;
      const ratio =
        topperScore > 0 ? Math.max(0, Math.min(1, finalScore / topperScore)) : 0;
      percentile = Number(Math.max(1, Math.min(99.8, ratio * 98 + 1)).toFixed(1));
      rank = Math.max(1, Math.round(((100 - percentile) / 100) * totalCandidates) + 1);
    }

    if (typeof sessionId === 'string') {
      examSessions.delete(sessionId);
    }

    res.json({
      score: finalScore,
      maxScore,
      positiveMarks: session.positiveMarks,
      negativeMarks: session.negativeMarks,
      correctCount,
      incorrectCount,
      skippedCount,
      accuracyPct,
      durationSeconds: Math.max(0, Math.floor(Number(durationSeconds) || 0)),
      rank,
      totalCandidates,
      percentile,
      averageScore,
      topperScore,
      usesLiveBenchmarks,
      topicPerformance,
      weakAreas,
      solutions: detailedSolutions,
    });
  });

  // ---------------------------------------------------------------------------
  // 4. Mount Vite Dev Middlewares OR Production Static Bundle
  // ---------------------------------------------------------------------------
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Prashna full-stack server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
