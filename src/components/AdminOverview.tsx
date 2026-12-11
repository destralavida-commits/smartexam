import React from 'react';
import { BookOpen, ClipboardCheck, GraduationCap, Users } from 'lucide-react';
import type { Exam, ExamResult, SchoolClass, Subject } from '../types/models';
import type { AdminSection } from './AdminLayout';

interface AdminOverviewProps {
  classes: SchoolClass[];
  subjects: Subject[];
  exams: Exam[];
  results: ExamResult[];
  loading: boolean;
  onNavigate: (section: AdminSection) => void;
}

export const AdminOverview: React.FC<AdminOverviewProps> = ({
  classes,
  subjects,
  exams,
  results,
  loading,
  onNavigate,
}) => {
  const activeExamsCount = exams.filter((e) => e.status === 'active').length;
  const passedCount = results.filter((r) => r.passed).length;
  const avgScore =
    results.length > 0
      ? Math.round((results.reduce((sum, r) => sum + r.score, 0) / results.length) * 10) / 10
      : 0;

  const recentExams = [...exams].slice(0, 5);
  const recentResults = [...results].slice(0, 5);

  const stats = [
    {
      label: 'Jumlah Kelas',
      value: classes.length,
      detail: `${classes.filter((c) => c.isActive).length} aktif`,
      icon: Users,
      section: 'classes' as AdminSection,
    },
    {
      label: 'Mata Pelajaran',
      value: subjects.length,
      detail: 'Tersedia di kurikulum',
      icon: BookOpen,
      section: 'subjects' as AdminSection,
    },
    {
      label: 'Jumlah Ujian',
      value: exams.length,
      detail: `${activeExamsCount} ujian aktif`,
      icon: ClipboardCheck,
      section: 'exams' as AdminSection,
    },
    {
      label: 'Peserta Ujian',
      value: results.length,
      detail: results.length > 0 ? `Rata-rata nilai ${avgScore}` : 'Belum ada peserta',
      icon: GraduationCap,
      section: 'results' as AdminSection,
    },
  ];

  const statusLabel = (status: Exam['status']) => {
    if (status === 'active') return 'Aktif';
    if (status === 'finished') return 'Selesai';
    return 'Draft';
  };

  const statusStyle = (status: Exam['status']) => {
    if (status === 'active') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (status === 'finished') return 'bg-slate-100 text-slate-700 border-slate-200';
    return 'bg-amber-50 text-amber-800 border-amber-200';
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F294A] tracking-tight">
            Ringkasan Ujian Sekolah
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Pantau statistik kelas, ujian aktif, dan rekap hasil siswa secara langsung.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('banks')}
            className="px-4 py-2 text-sm font-medium text-[#0F294A] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            Unggah Soal PDF
          </button>
          <button
            type="button"
            onClick={() => onNavigate('exams')}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#0F294A] hover:bg-blue-900 rounded-lg transition-colors whitespace-nowrap"
          >
            Buat Ujian Baru
          </button>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => onNavigate(item.section)}
              className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-blue-300 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">{item.label}</span>
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#2563EB] flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3 text-3xl font-bold text-[#0F294A] tabular-nums">
                {loading ? '—' : item.value}
              </div>
              <div className="mt-1 text-xs text-slate-500">{item.detail}</div>
            </button>
          );
        })}
      </div>

      {/* Two-Column Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Ujian Terbaru */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-bold text-[#0F294A]">Ujian Terbaru</h2>
            <button
              type="button"
              onClick={() => onNavigate('exams')}
              className="text-xs font-semibold text-[#2563EB] hover:underline"
            >
              Lihat semua
            </button>
          </div>
          {recentExams.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm text-slate-500">Belum ada ujian yang dibuat.</p>
              <button
                type="button"
                onClick={() => onNavigate('exams')}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg"
              >
                Buat Ujian Pertama
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentExams.map((exam) => (
                <div key={exam.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{exam.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {exam.subjectName} · {exam.questionCount} soal · KKM {exam.kkm}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 text-xs font-medium border rounded-md shrink-0 ${statusStyle(
                      exam.status
                    )}`}
                  >
                    {statusLabel(exam.status)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Ringkasan Hasil Ujian */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#0F294A]">Ringkasan Hasil Ujian</h2>
              {results.length > 0 && (
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {passedCount} Tuntas · {results.length - passedCount} Belum Tuntas
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('results')}
              className="text-xs font-semibold text-[#2563EB] hover:underline"
            >
              Rekap lengkap
            </button>
          </div>
          {recentResults.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-slate-500">
                Belum ada siswa yang menyelesaikan ujian.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentResults.map((res) => (
                <div key={res.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {res.studentName}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {res.className} · {res.examTitle}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-[#0F294A] tabular-nums">{res.score}</p>
                    <p
                      className={`text-[11px] font-semibold ${
                        res.passed ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {res.passed ? 'TUNTAS' : 'BELUM TUNTAS'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
