import React from 'react';
import { Award, CheckCircle2, Home, XCircle } from 'lucide-react';
import type { ExamResult } from '../types/models';
import { BrandLogo } from './BrandLogo';

interface StudentResultViewProps {
  result: ExamResult;
  schoolName: string;
  onBackToHome: () => void;
}

export const StudentResultView: React.FC<StudentResultViewProps> = ({
  result,
  schoolName,
  onBackToHome,
}) => {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <BrandLogo size="sm" />
          <span className="text-xs text-slate-500">{schoolName}</span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-lg w-full bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-2">
            <div
              className={`w-14 h-14 rounded-2xl mx-auto flex items-center justify-center ${
                result.passed ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
              }`}
            >
              <Award className="w-8 h-8" />
            </div>
            <h1 className="text-xl font-bold text-[#0F294A]">Ujian Selesai Dikerjakan</h1>
            <p className="text-sm text-slate-500">
              Berikut hasil penilaian otomatis untuk ujian Anda.
            </p>
          </div>

          {/* Score Highlight */}
          <div
            className={`rounded-xl border p-5 text-center space-y-1.5 ${
              result.passed
                ? 'bg-emerald-50/70 border-emerald-200'
                : 'bg-red-50/70 border-red-200'
            }`}
          >
            <p className="text-xs font-semibold text-slate-600">Nilai Akhir</p>
            <p className="text-5xl font-extrabold text-[#0F294A] tabular-nums">{result.score}</p>
            <div className="pt-1 flex items-center justify-center gap-2">
              {result.passed ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              ) : (
                <XCircle className="w-4 h-4 text-red-700" />
              )}
              <span
                className={`text-sm font-bold ${
                  result.passed ? 'text-emerald-800' : 'text-red-800'
                }`}
              >
                {result.passed ? 'TUNTAS' : 'BELUM TUNTAS'}
              </span>
              <span className="text-xs text-slate-500 tabular-nums">(KKM {result.kkm})</span>
            </div>
          </div>

          {/* Detailed Breakdown */}
          <dl className="divide-y divide-slate-100 border border-slate-200 rounded-xl px-4 text-sm">
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-slate-500">Nama Siswa</dt>
              <dd className="font-semibold text-slate-900 text-right">{result.studentName}</dd>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-slate-500">Kelas</dt>
              <dd className="font-medium text-slate-800 text-right">{result.className}</dd>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-slate-500">Mata Pelajaran</dt>
              <dd className="font-medium text-slate-800 text-right">{result.subjectName}</dd>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-slate-500">Nama Ujian</dt>
              <dd className="font-medium text-slate-800 text-right">{result.examTitle}</dd>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-slate-500">Jumlah Soal</dt>
              <dd className="font-semibold text-slate-900 text-right tabular-nums">
                {result.totalQuestions}
              </dd>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-slate-500">Jawaban Benar</dt>
              <dd className="font-semibold text-emerald-700 text-right tabular-nums">
                {result.correctCount}
              </dd>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-slate-500">Jawaban Salah</dt>
              <dd className="font-semibold text-red-600 text-right tabular-nums">
                {result.wrongCount}
              </dd>
            </div>
          </dl>

          <button
            type="button"
            onClick={onBackToHome}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#0F294A] hover:bg-blue-900 rounded-xl transition-colors"
          >
            <Home className="w-4 h-4" />
            Kembali ke Halaman Awal
          </button>
        </div>
      </main>
    </div>
  );
};
