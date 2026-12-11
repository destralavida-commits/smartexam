import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { getApp, getApps, initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

type AnswerOption = 'A' | 'B' | 'C' | 'D';

interface StoredExamKeys {
  examId: string;
  kkm: number;
  totalQuestions: number;
  keys: Record<string, AnswerOption>;
  updatedAt: string;
}

const VALID_ID = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_OPTIONS = new Set<AnswerOption>(['A', 'B', 'C', 'D']);

const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8')) as {
  projectId: string;
  firestoreDatabaseId?: string;
};

const SIGNING_SECRET =
  process.env.GRADING_SIGNING_SECRET && process.env.GRADING_SIGNING_SECRET.trim().length > 0
    ? process.env.GRADING_SIGNING_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const VAULT_PATH = path.resolve(process.cwd(), '.ujian-cerdas-vault.json');

// Initialize Firebase Admin Auth for verifying Firebase ID tokens (needs no IAM)
let adminAuthInstance: ReturnType<typeof getAuth> | null = null;
let adminFirestoreInstance: ReturnType<typeof getFirestore> | null = null;

function initFirebaseAdmin(): void {
  const serviceAccountRaw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (serviceAccountRaw) {
    const parsedCred = JSON.parse(serviceAccountRaw);
    const app = getApps().length
      ? getApp()
      : initializeApp({
          credential: cert(parsedCred),
          projectId: firebaseConfig.projectId,
        });
    adminAuthInstance = getAuth(app);
    adminFirestoreInstance =
      firebaseConfig.firestoreDatabaseId && firebaseConfig.firestoreDatabaseId !== '(default)'
        ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
        : getFirestore(app);
  } else {
    const app = getApps().length
      ? getApp()
      : initializeApp({
          projectId: firebaseConfig.projectId,
        });
    adminAuthInstance = getAuth(app);
  }
}

initFirebaseAdmin();

function readVault(): Record<string, StoredExamKeys> {
  try {
    if (!fs.existsSync(VAULT_PATH)) return {};
    const raw = fs.readFileSync(VAULT_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeVault(vault: Record<string, StoredExamKeys>): void {
  try {
    fs.writeFileSync(VAULT_PATH, JSON.stringify(vault, null, 2), 'utf8');
  } catch (err) {
    console.warn('Unable to persist grading vault to disk:', err);
  }
}

const memoryVault: Record<string, StoredExamKeys> = readVault();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));

async function verifyAdminRequest(req: Request, res: Response): Promise<{ uid: string; email?: string } | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Token otentikasi tidak ditemukan.' });
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || !adminAuthInstance) {
    res.status(401).json({ error: 'Layanan otentikasi tidak tersedia.' });
    return null;
  }

  try {
    const decoded = await adminAuthInstance.verifyIdToken(token);
    if (adminFirestoreInstance) {
      const userSnap = await adminFirestoreInstance.collection('users').doc(decoded.uid).get();
      const isListedAdmin = userSnap.exists && userSnap.data()?.role === 'admin';
      const isBootstrapped =
        decoded.email === 'nurapriliawijayanti1994@gmail.com' && decoded.email_verified === true;
      if (!isListedAdmin && !isBootstrapped) {
        res.status(403).json({ error: 'Akses ditolak. Akun bukan admin.' });
        return null;
      }
    }
    return { uid: decoded.uid, email: decoded.email };
  } catch {
    res.status(401).json({ error: 'Token admin tidak valid atau sudah kedaluwarsa.' });
    return null;
  }
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'ujian-cerdas-grading',
    serverFirestoreEnabled: Boolean(adminFirestoreInstance),
  });
});

// Admin-only endpoint to register/sync exam answer keys for secure server-side grading
app.post('/api/exams/:examId/keys', async (req, res) => {
  const admin = await verifyAdminRequest(req, res);
  if (!admin) return;

  const { examId } = req.params;
  if (!VALID_ID.test(examId)) {
    res.status(400).json({ error: 'ID ujian tidak valid.' });
    return;
  }

  const { kkm, totalQuestions, keys } = req.body ?? {};
  if (
    typeof kkm !== 'number' ||
    !Number.isInteger(kkm) ||
    kkm < 0 ||
    kkm > 100 ||
    typeof totalQuestions !== 'number' ||
    !Number.isInteger(totalQuestions) ||
    totalQuestions < 1 ||
    totalQuestions > 500 ||
    !keys ||
    typeof keys !== 'object' ||
    Array.isArray(keys)
  ) {
    res.status(400).json({ error: 'Payload kunci jawaban ujian tidak valid.' });
    return;
  }

  const sanitizedKeys: Record<string, AnswerOption> = {};
  for (const [qId, opt] of Object.entries(keys)) {
    if (!VALID_ID.test(qId) || typeof opt !== 'string' || !VALID_OPTIONS.has(opt as AnswerOption)) {
      res.status(400).json({ error: `Kunci jawaban tidak valid untuk soal ${qId}.` });
      return;
    }
    sanitizedKeys[qId] = opt as AnswerOption;
  }

  if (Object.keys(sanitizedKeys).length === 0) {
    res.status(400).json({ error: 'Daftar kunci jawaban tidak boleh kosong.' });
    return;
  }

  memoryVault[examId] = {
    examId,
    kkm,
    totalQuestions,
    keys: sanitizedKeys,
    updatedAt: new Date().toISOString(),
  };
  writeVault(memoryVault);

  res.json({ ok: true, examId, syncedCount: Object.keys(sanitizedKeys).length });
});

// Public student grading endpoint: never exposes correctAnswer to client browser
app.post('/api/student/submit-exam', async (req, res) => {
  const { sessionId, examId, answers } = req.body ?? {};

  if (
    typeof sessionId !== 'string' ||
    !VALID_ID.test(sessionId) ||
    typeof examId !== 'string' ||
    !VALID_ID.test(examId) ||
    !answers ||
    typeof answers !== 'object' ||
    Array.isArray(answers)
  ) {
    res.status(400).json({ error: 'Data pengiriman ujian tidak valid.' });
    return;
  }

  // Validate all submitted answers
  const sanitizedAnswers: Record<string, AnswerOption> = {};
  for (const [qId, opt] of Object.entries(answers)) {
    if (!VALID_ID.test(qId)) continue;
    if (typeof opt === 'string' && VALID_OPTIONS.has(opt as AnswerOption)) {
      sanitizedAnswers[qId] = opt as AnswerOption;
    }
  }

  try {
    let keyRecord: StoredExamKeys | null = null;

    if (adminFirestoreInstance) {
      const keySnap = await adminFirestoreInstance.collection('examAnswerKeys').doc(examId).get();
      if (keySnap.exists) {
        const data = keySnap.data() as StoredExamKeys;
        keyRecord = {
          examId,
          kkm: Number(data.kkm ?? 70),
          totalQuestions: Number(data.totalQuestions ?? Object.keys(data.keys || {}).length),
          keys: data.keys || {},
          updatedAt: new Date().toISOString(),
        };
      }
    }

    if (!keyRecord) {
      keyRecord = memoryVault[examId] ?? null;
    }

    if (!keyRecord) {
      res.status(503).json({
        error:
          'Kunci jawaban ujian belum tersinkronisasi ke server penilai. Silakan minta admin menyimpan ulang ujian ini.',
      });
      return;
    }

    const questionIds = Object.keys(keyRecord.keys);
    const totalQuestions = keyRecord.totalQuestions || questionIds.length;
    if (totalQuestions <= 0) {
      res.status(400).json({ error: 'Jumlah soal ujian tidak valid.' });
      return;
    }

    let correctCount = 0;
    for (const qId of questionIds) {
      if (sanitizedAnswers[qId] && sanitizedAnswers[qId] === keyRecord.keys[qId]) {
        correctCount += 1;
      }
    }

    const wrongCount = Math.max(0, totalQuestions - correctCount);
    const rawScore = (correctCount / totalQuestions) * 100;
    const score = Math.round(rawScore * 100) / 100;
    const passed = score >= keyRecord.kkm;
    const gradedAt = new Date().toISOString();

    let serverPersisted = false;

    // If full Admin Firestore access is configured (e.g. Vercel deployment with service account),
    // verify session status and persist examResults server-side inside a transaction.
    if (adminFirestoreInstance) {
      const sessionRef = adminFirestoreInstance.collection('examSessions').doc(sessionId);
      const resultRef = adminFirestoreInstance.collection('examResults').doc(sessionId);

      await adminFirestoreInstance.runTransaction(async (tx) => {
        const sessionSnap = await tx.get(sessionRef);
        const existingResultSnap = await tx.get(resultRef);
        if (!sessionSnap.exists) {
          throw new Error('SESSION_NOT_FOUND');
        }
        const sessionData = sessionSnap.data()!;
        if (sessionData.status === 'submitted' || existingResultSnap.exists) {
          throw new Error('ALREADY_SUBMITTED');
        }

        const startedMillis =
          typeof sessionData.startedAt?.toMillis === 'function'
            ? sessionData.startedAt.toMillis()
            : Date.now();
        const durationSeconds = Math.max(1, Math.round((Date.now() - startedMillis) / 1000));

        tx.update(sessionRef, {
          status: 'submitted',
          answeredCount: Object.keys(sanitizedAnswers).length,
          submittedAt: FieldValue.serverTimestamp(),
        });

        tx.set(resultRef, {
          id: sessionId,
          sessionId,
          examId: sessionData.examId,
          examTitle: sessionData.examTitle,
          subjectId: sessionData.subjectId,
          subjectName: sessionData.subjectName,
          studentName: sessionData.studentName,
          classId: sessionData.classId,
          className: sessionData.className,
          totalQuestions,
          correctCount,
          wrongCount,
          score,
          kkm: keyRecord!.kkm,
          passed,
          durationSeconds,
          submittedAt: FieldValue.serverTimestamp(),
        });
      });

      serverPersisted = true;
    }

    const signaturePayload = `${sessionId}:${examId}:${correctCount}:${totalQuestions}:${score}`;
    const signature = crypto
      .createHmac('sha256', SIGNING_SECRET)
      .update(signaturePayload)
      .digest('hex');

    res.json({
      ok: true,
      sessionId,
      examId,
      totalQuestions,
      correctCount,
      wrongCount,
      score,
      kkm: keyRecord.kkm,
      passed,
      gradedAt,
      signature,
      serverPersisted,
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'ALREADY_SUBMITTED') {
      res.status(409).json({ error: 'Ujian untuk sesi ini sudah pernah dikirim sebelumnya.' });
      return;
    }
    if (err instanceof Error && err.message === 'SESSION_NOT_FOUND') {
      res.status(404).json({ error: 'Sesi ujian tidak ditemukan.' });
      return;
    }
    console.error('Grading error:', err);
    res.status(500).json({ error: 'Terjadi kesalahan saat menilai jawaban di server.' });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (!process.env.VERCEL) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  if (!process.env.VERCEL) {
    const port = Number(process.env.PORT || 3000);
    app.listen(port, '0.0.0.0', () => {
      console.log(`UJIAN CERDAS server listening on http://0.0.0.0:${port}`);
    });
  }
}

void startServer();

export default app;
