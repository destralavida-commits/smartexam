import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Send,
  WifiOff,
} from 'lucide-react';
import { saveStudentAnswer, submitAndGradeStudentExam } from '../services/firestoreService';
import type {
  AnswerOption,
  Exam,
  ExamQuestion,
  ExamResult,
  ExamSession,
} from '../types/models';
import { BrandLogo } from './BrandLogo';

interface StudentExamRunnerProps {
  exam: Exam;
  session: ExamSession;
  questions: ExamQuestion[];
  initialAnswers: Record<string, AnswerOption>;
  startedAtMs: number;
  onCompleted: (result: ExamResult) => void;
}

const SESSION_STORAGE_KEY = 'ujian_cerdas_active_session_v1';

function formatCountdown(secondsLeft: number): string {
  const safe = Math.max(0, secondsLeft);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const StudentExamRunner: React.FC<StudentExamRunnerProps> = ({
  exam,
  session,
  questions,
  initialAnswers,
  startedAtMs,
  onCompleted,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, AnswerOption>>(initialAnswers);
  const [pendingSyncIds, setPendingSyncIds] = useState<Set<string>>(new Set());
  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const totalDurationSeconds = exam.durationMinutes * 60;
  const [secondsLeft, setSecondsLeft] = useState<number>(() => {
    const elapsed = Math.floor((Date.now() - startedAtMs) / 1000);
    return Math.max(0, totalDurationSeconds - elapsed);
  });

  const submittedRef = useRef(false);
  const answersRef = useRef(answers);
  answersRef.current = answers;

  const currentQuestion = questions[currentIndex];
  const answeredCount = Object.keys(answers).length;

  const persistLocalBackup = useCallback(
    (nextAnswers: Record<string, AnswerOption>) => {
      try {
        sessionStorage.setItem(
          SESSION_STORAGE_KEY,
          JSON.stringify({
            sessionId: session.id,
            examId: exam.id,
            startedAtMs,
            localAnswers: nextAnswers,
          })
        );
      } catch {
        // Ignore storage quota warning
      }
    },
    [session.id, exam.id, startedAtMs]
  );

  const flushPendingAnswers = useCallback(
    async (idsToSync: string[], currentMap: Record<string, AnswerOption>) => {
      for (const qId of idsToSync) {
        const opt = currentMap[qId];
        if (!opt) continue;
        try {
          await saveStudentAnswer({
            sessionId: session.id,
            examId: exam.id,
            questionId: qId,
            selectedOption: opt,
            answeredCount: Object.keys(currentMap).length,
          });
          setPendingSyncIds((prev) => {
            const copy = new Set(prev);
            copy.delete(qId);
            return copy;
          });
        } catch {
          // Keep in pendingSyncIds for retry
        }
      }
    },
    [session.id, exam.id]
  );

  useEffect(() => {
    const onOnline = () => {
      setIsOffline(false);
      if (pendingSyncIds.size > 0) {
        void flushPendingAnswers(Array.from(pendingSyncIds), answersRef.current);
      }
    };
    const onOffline = () => setIsOffline(true);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [pendingSyncIds, flushPendingAnswers]);

  const handleFinalSubmit = useCallback(async () => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    setShowSubmitConfirm(false);

    try {
      const durationSeconds = Math.max(1, Math.round((Date.now() - startedAtMs) / 1000));
      const result = await submitAndGradeStudentExam({
        session,
        answers: answersRef.current,
        durationSeconds,
      });
      onCompleted(result);
    } catch (err) {
      submittedRef.current = false;
      setSubmitting(false);
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Gagal mengirim jawaban. Periksa koneksi internet Anda lalu coba kirim lagi.'
      );
    }
  }, [startedAtMs, session, onCompleted]);

  // Countdown timer with auto-submit on timeout
  useEffect(() => {
    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAtMs) / 1000);
      const remaining = Math.max(0, totalDurationSeconds - elapsed);
      setSecondsLeft(remaining);
      if (remaining <= 0 && !submittedRef.current) {
        clearInterval(interval);
        void handleFinalSubmit();
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [startedAtMs, totalDurationSeconds, handleFinalSubmit]);

  const handleSelectOption = async (opt: AnswerOption) => {
    if (!currentQuestion || submitting) return;
    const nextAnswers = { ...answers, [currentQuestion.id]: opt };
    setAnswers(nextAnswers);
    persistLocalBackup(nextAnswers);

    try {
      await saveStudentAnswer({
        sessionId: session.id,
        examId: exam.id,
        questionId: currentQuestion.id,
        selectedOption: opt,
        answeredCount: Object.keys(nextAnswers).length,
      });
      setPendingSyncIds((prev) => {
        if (!prev.has(currentQuestion.id)) return prev;
        const copy = new Set(prev);
        copy.delete(currentQuestion.id);
        return copy;
      });
    } catch {
      setPendingSyncIds((prev) => new Set(prev).add(currentQuestion.id));
    }
  };

  const isLowTime = secondsLeft <= 300;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Compact Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo size="sm" />
            <div className="hidden sm:block border-l border-slate-200 pl-3 min-w-0">
              <p className="text-sm font-bold text-[#0F294A] truncate">{exam.title}</p>
              <p className="text-xs text-slate-500 truncate">
                {exam.subjectName} · {session.studentName} ({session.className})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm font-mono font-bold tabular-nums ${
                isLowTime
                  ? 'bg-red-50 border-red-300 text-red-700'
                  : 'bg-blue-50 border-blue-200 text-[#0F294A]'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>{formatCountdown(secondsLeft)}</span>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => setShowSubmitConfirm(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F294A] hover:bg-blue-900 disabled:opacity-60 rounded-lg whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              Selesai Ujian
            </button>
          </div>
        </div>

        {/* Mobile student info strip */}
        <div className="sm:hidden px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <span className="font-semibold truncate">{session.studentName}</span>
          <span className="truncate">{exam.subjectName}</span>
        </div>
      </header>

      {(isOffline || pendingSyncIds.size > 0) && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-900 flex items-center justify-center gap-2">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>
            Koneksi terputus sementara — jawaban Anda tetap aman tersimpan di perangkat dan akan
            disinkronkan otomatis.
          </span>
        </div>
      )}

      {submitError && (
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-4">
          <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center justify-between gap-3">
            <span>{submitError}</span>
            <button
              type="button"
              onClick={() => void handleFinalSubmit()}
              className="px-3 py-1.5 font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md shrink-0"
            >
              Kirim Ulang
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Question Card */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 sm:p-7 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <span className="text-sm font-bold text-[#0F294A] tabular-nums">
              Soal {currentIndex + 1} dari {questions.length}
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              Terjawab: {answeredCount} / {questions.length}
            </span>
          </div>

          {currentQuestion && (
            <div className="space-y-5">
              <p className="text-base sm:text-lg text-slate-900 leading-relaxed whitespace-pre-line">
                {currentQuestion.questionText}
              </p>

              {currentQuestion.imageUrl && (
                <div className="border border-slate-200 rounded-lg p-3 bg-slate-50 inline-block max-w-full">
                  <img
                    src={currentQuestion.imageUrl}
                    alt={`Gambar soal nomor ${currentIndex + 1}`}
                    className="max-h-72 w-auto object-contain rounded"
                    referrerPolicy="no-referrer"
                  />
                </div>
              )}

              <div className="space-y-3 pt-2">
                {(['A', 'B', 'C', 'D'] as AnswerOption[]).map((opt) => {
                  const text =
                    opt === 'A'
                      ? currentQuestion.optionA
                      : opt === 'B'
                      ? currentQuestion.optionB
                      : opt === 'C'
                      ? currentQuestion.optionC
                      : currentQuestion.optionD;
                  const selected = answers[currentQuestion.id] === opt;

                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => void handleSelectOption(opt)}
                      className={`w-full text-left flex items-start gap-3.5 p-3.5 sm:p-4 rounded-xl border transition-colors min-h-[52px] ${
                        selected
                          ? 'bg-blue-50 border-[#2563EB] text-[#0F294A]'
                          : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50 hover:border-slate-300'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-lg text-sm font-bold flex items-center justify-center shrink-0 border ${
                          selected
                            ? 'bg-[#2563EB] text-white border-[#2563EB]'
                            : 'bg-slate-100 text-[#0F294A] border-slate-200'
                        }`}
                      >
                        {opt}
                      </span>
                      <span className="text-sm sm:text-base leading-relaxed pt-0.5">{text}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Previous / Next Controls */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-40 rounded-lg"
            >
              <ChevronLeft className="w-4 h-4" />
              Sebelumnya
            </button>

            {currentIndex < questions.length - 1 ? (
              <button
                type="button"
                onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg"
              >
                Selanjutnya
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowSubmitConfirm(true)}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F294A] hover:bg-blue-900 rounded-lg"
              >
                <CheckCircle2 className="w-4 h-4" />
                Selesai Ujian
              </button>
            )}
          </div>
        </section>

        {/* Question Number Navigator */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#0F294A]">Navigasi Nomor Soal</h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {answeredCount}/{questions.length}
            </span>
          </div>

          <div className="grid grid-cols-5 gap-2">
            {questions.map((q, idx) => {
              const isCurrent = idx === currentIndex;
              const isAnswered = Boolean(answers[q.id]);
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={`h-10 rounded-lg text-xs font-bold tabular-nums border transition-colors ${
                    isCurrent
                      ? 'bg-[#0F294A] text-white border-[#0F294A] ring-2 ring-blue-300'
                      : isAnswered
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-4 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-emerald-100 border border-emerald-300 inline-block" />
              Sudah dijawab
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-white border border-slate-300 inline-block" />
              Belum dijawab
            </span>
          </div>
        </aside>
      </main>

      {/* Confirm Finish Modal */}
      {showSubmitConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-5">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="text-lg font-bold text-[#0F294A]">Akhiri &amp; Kirim Ujian?</h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Anda telah menjawab <strong>{answeredCount}</strong> dari{' '}
                  <strong>{questions.length}</strong> soal. Setelah dikirim, jawaban tidak dapat
                  diubah kembali.
                </p>
              </div>
            </div>

            {answeredCount < questions.length && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
                Masih ada {questions.length - answeredCount} soal yang belum dijawab.
              </div>
            )}

            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowSubmitConfirm(false)}
                className="flex-1 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
              >
                Periksa Lagi
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleFinalSubmit()}
                className="flex-1 px-4 py-2.5 text-sm font-semibold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 rounded-lg"
              >
                {submitting ? 'Mengirim...' : 'Kirim Jawaban'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
