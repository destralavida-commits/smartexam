import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Clock,
  Lock,
  Play,
  RefreshCw,
  UserCheck,
} from 'lucide-react';
import {
  createStudentExamSession,
  getExamResultBySession,
  getExamSession,
  getExistingSessionAnswers,
  getSchoolSettings,
  listClasses,
  listExams,
  listPublicExamQuestions,
} from '../services/firestoreService';
import type {
  AnswerOption,
  Exam,
  ExamQuestion,
  ExamResult,
  ExamSession,
  SchoolClass,
} from '../types/models';
import { BrandLogo } from './BrandLogo';
import { StudentExamRunner } from './StudentExamRunner';
import { StudentResultView } from './StudentResultView';

interface StudentPortalProps {
  onGoToAdmin: () => void;
}

interface ActiveAttempt {
  exam: Exam;
  session: ExamSession;
  questions: ExamQuestion[];
  initialAnswers: Record<string, AnswerOption>;
  startedAtMs: number;
}

const SESSION_STORAGE_KEY = 'ujian_cerdas_active_session_v1';

export const StudentPortal: React.FC<StudentPortalProps> = ({ onGoToAdmin }) => {
  const [schoolName, setSchoolName] = useState('Sistem Ujian Online Sekolah');
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [activeExams, setActiveExams] = useState<Exam[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [studentName, setStudentName] = useState('');
  const [selectedClassId, setSelectedClassId] = useState('');
  const [confirmExam, setConfirmExam] = useState<Exam | null>(null);
  const [startingExam, setStartingExam] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const [activeAttempt, setActiveAttempt] = useState<ActiveAttempt | null>(null);
  const [completedResult, setCompletedResult] = useState<ExamResult | null>(null);

  const loadPortalData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [setting, clsList, examList] = await Promise.all([
        getSchoolSettings().catch(() => ({ schoolName: 'Sistem Ujian Online Sekolah', academicYear: '' })),
        listClasses(true),
        listExams(true),
      ]);
      if (setting.schoolName) setSchoolName(setting.schoolName);
      setClasses(clsList);
      setActiveExams(examList);
      if (clsList.length > 0 && !selectedClassId) {
        setSelectedClassId(clsList[0].id);
      }
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Gagal memuat daftar ujian. Silakan coba lagi.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPortalData();
  }, []);

  // Check if there is an in-progress session in sessionStorage on reload
  useEffect(() => {
    const restoreSession = async () => {
      const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (!raw) return;
      try {
        const saved = JSON.parse(raw) as {
          sessionId: string;
          examId: string;
          startedAtMs: number;
          localAnswers?: Record<string, AnswerOption>;
        };
        const [session, examList] = await Promise.all([
          getExamSession(saved.sessionId),
          listExams(true),
        ]);
        if (!session) {
          sessionStorage.removeItem(SESSION_STORAGE_KEY);
          return;
        }
        if (session.status === 'submitted') {
          const existingRes = await getExamResultBySession(session.id);
          sessionStorage.removeItem(SESSION_STORAGE_KEY);
          if (existingRes) setCompletedResult(existingRes);
          return;
        }
        const matchedExam = examList.find((e) => e.id === saved.examId);
        if (!matchedExam) return;
        const questions = await listPublicExamQuestions(matchedExam.id);
        const serverAnswers = await getExistingSessionAnswers(
          session.id,
          questions.map((q) => q.id)
        );
        setActiveAttempt({
          exam: matchedExam,
          session,
          questions,
          initialAnswers: { ...(saved.localAnswers || {}), ...serverAnswers },
          startedAtMs: saved.startedAtMs || Date.now(),
        });
      } catch {
        // Ignore broken saved session
      }
    };
    void restoreSession();
  }, []);

  const eligibleExams = useMemo(() => {
    if (!selectedClassId) return [];
    const now = Date.now();
    return activeExams.filter((exam) => {
      if (exam.status !== 'active') return false;
      if (!exam.classIds.includes(selectedClassId)) return false;
      const startMs = new Date(exam.startTime).getTime();
      const endMs = new Date(exam.endTime).getTime();
      if (!Number.isNaN(startMs) && now < startMs) return false;
      if (!Number.isNaN(endMs) && now > endMs) return false;
      return true;
    });
  }, [activeExams, selectedClassId]);

  const selectedClass = classes.find((c) => c.id === selectedClassId);

  const handleSelectExam = (exam: Exam) => {
    setStartError(null);
    if (!studentName.trim()) {
      setStartError('Silakan masukkan Nama Lengkap Anda terlebih dahulu.');
      return;
    }
    if (!selectedClass) {
      setStartError('Silakan pilih kelas Anda terlebih dahulu.');
      return;
    }
    setConfirmExam(exam);
  };

  const handleStartConfirmedExam = async () => {
    if (!confirmExam || !selectedClass || !studentName.trim()) return;
    setStartingExam(true);
    setStartError(null);

    try {
      const questions = await listPublicExamQuestions(confirmExam.id);
      if (questions.length === 0) {
        setStartError('Ujian ini belum memiliki soal. Hubungi guru atau pengawas.');
        setConfirmExam(null);
        return;
      }

      const session = await createStudentExamSession({
        exam: confirmExam,
        studentName: studentName.trim(),
        classId: selectedClass.id,
        className: selectedClass.name,
      });

      const startedAtMs = Date.now();
      sessionStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify({
          sessionId: session.id,
          examId: confirmExam.id,
          startedAtMs,
          localAnswers: {},
        })
      );

      setConfirmExam(null);
      setActiveAttempt({
        exam: confirmExam,
        session,
        questions,
        initialAnswers: {},
        startedAtMs,
      });
    } catch (err) {
      setStartError(
        err instanceof Error
          ? err.message
          : 'Gagal memulai sesi ujian. Pastikan ujian masih aktif.'
      );
      setConfirmExam(null);
    } finally {
      setStartingExam(false);
    }
  };

  if (completedResult) {
    return (
      <StudentResultView
        result={completedResult}
        schoolName={schoolName}
        onBackToHome={() => {
          setCompletedResult(null);
          setActiveAttempt(null);
          void loadPortalData();
        }}
      />
    );
  }

  if (activeAttempt) {
    return (
      <StudentExamRunner
        exam={activeAttempt.exam}
        session={activeAttempt.session}
        questions={activeAttempt.questions}
        initialAnswers={activeAttempt.initialAnswers}
        startedAtMs={activeAttempt.startedAtMs}
        onCompleted={(result) => {
          sessionStorage.removeItem(SESSION_STORAGE_KEY);
          setActiveAttempt(null);
          setCompletedResult(result);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Bar Contract: Brand — Nav — Primary Action */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <BrandLogo size="sm" />
          <div className="flex items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={onGoToAdmin}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#0F294A] bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Lock className="w-3.5 h-3.5" />
              Login Admin
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
        {/* Welcome Hero */}
        <section className="bg-[#0F294A] text-white rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <p className="text-xs font-semibold text-blue-200">{schoolName}</p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance">
              Selamat Datang di UJIAN CERDAS
            </h1>
            <p className="text-sm text-blue-100 leading-relaxed">
              Masukkan nama lengkap dan pilih kelas Anda untuk melihat daftar ujian online yang
              sedang berlangsung.
            </p>
          </div>
          <BrandLogo size="lg" showSubtitle darkText={false} />
        </section>

        {/* Student Identity Form */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <UserCheck className="w-5 h-5 text-[#2563EB]" />
            <h2 className="text-base font-bold text-[#0F294A]">Identitas Peserta Ujian</h2>
          </div>

          {startError && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2.5 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{startError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="student-fullname" className="block text-sm font-medium text-slate-700">
                Nama Lengkap Siswa
              </label>
              <input
                id="student-fullname"
                type="text"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                maxLength={120}
                placeholder="Contoh: Ahmad Budi Santoso"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="student-class" className="block text-sm font-medium text-slate-700">
                Pilih Kelas
              </label>
              <select
                id="student-class"
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {classes.length === 0 && <option value="">Belum ada kelas aktif</option>}
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Active Exams for Selected Class */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#0F294A]">
                Daftar Ujian Aktif {selectedClass ? `— ${selectedClass.name}` : ''}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Hanya ujian yang aktif dan sedang dalam jadwal pelaksanaan yang ditampilkan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadPortalData()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Muat Ulang
            </button>
          </div>

          {loadError && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700">
              {loadError}
            </div>
          )}

          {loading ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              Memuat jadwal ujian aktif...
            </div>
          ) : eligibleExams.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
              <BookOpen className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">
                Belum ada ujian aktif untuk kelas ini sekarang.
              </p>
              <p className="text-xs text-slate-500">
                Pastikan Anda memilih kelas yang benar atau tunggu guru menerbitkan ujian.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {eligibleExams.map((exam) => (
                <div
                  key={exam.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-blue-300 transition-colors"
                >
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[#2563EB]">
                      {exam.subjectName}
                    </div>
                    <h3 className="text-base font-bold text-[#0F294A]">{exam.title}</h3>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 tabular-nums">
                      <span>{exam.questionCount} soal pilihan ganda</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {exam.durationMinutes} menit
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>KKM {exam.kkm}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSelectExam(exam)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg transition-colors"
                  >
                    <Play className="w-4 h-4" />
                    Ikuti Ujian
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Start Confirmation Modal */}
      {confirmExam && selectedClass && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-5">
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-[#0F294A]">Konfirmasi Mulai Ujian</h2>
              <p className="text-xs text-slate-500">
                Periksa kembali data diri dan aturan ujian sebelum menekan tombol mulai.
              </p>
            </div>

            <dl className="bg-slate-50 border border-slate-200 rounded-lg p-4 grid grid-cols-2 gap-y-2.5 text-sm">
              <dt className="text-slate-500">Nama Siswa</dt>
              <dd className="font-semibold text-slate-900 text-right">{studentName.trim()}</dd>

              <dt className="text-slate-500">Kelas</dt>
              <dd className="font-medium text-slate-800 text-right">{selectedClass.name}</dd>

              <dt className="text-slate-500">Nama Ujian</dt>
              <dd className="font-medium text-slate-800 text-right">{confirmExam.title}</dd>

              <dt className="text-slate-500">Mata Pelajaran</dt>
              <dd className="font-medium text-slate-800 text-right">{confirmExam.subjectName}</dd>

              <dt className="text-slate-500">Jumlah Soal</dt>
              <dd className="font-medium text-slate-800 text-right tabular-nums">
                {confirmExam.questionCount} soal
              </dd>

              <dt className="text-slate-500">Durasi Waktu</dt>
              <dd className="font-bold text-[#0F294A] text-right tabular-nums">
                {confirmExam.durationMinutes} menit
              </dd>
            </dl>

            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={startingExam}
                onClick={() => setConfirmExam(null)}
                className="flex-1 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={startingExam}
                onClick={() => void handleStartConfirmedExam()}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 rounded-lg"
              >
                {startingExam ? 'Menyiapkan...' : 'Mulai Sekarang'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
