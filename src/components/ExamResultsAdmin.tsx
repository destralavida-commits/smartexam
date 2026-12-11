import React, { useMemo, useState } from 'react';
import writeXlsxFile, { type Row } from 'write-excel-file/browser';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { BarChart3, Download, Eye, FileDown, Search, Trash2, X } from 'lucide-react';
import { deleteExamResult } from '../services/firestoreService';
import type { Exam, ExamResult, SchoolClass, Subject } from '../types/models';

interface ExamResultsAdminProps {
  results: ExamResult[];
  exams: Exam[];
  classes: SchoolClass[];
  subjects: Subject[];
  schoolName: string;
  onRefresh: () => Promise<void>;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m === 0) return `${s} dtk`;
  return `${m} mnt ${s} dtk`;
}

export const ExamResultsAdmin: React.FC<ExamResultsAdminProps> = ({
  results,
  exams,
  classes,
  subjects,
  schoolName,
  onRefresh,
}) => {
  const [filterExamId, setFilterExamId] = useState('all');
  const [filterClassId, setFilterClassId] = useState('all');
  const [filterSubjectId, setFilterSubjectId] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedResult, setSelectedResult] = useState<ExamResult | null>(null);
  const [exporting, setExporting] = useState(false);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return results.filter((r) => {
      if (filterExamId !== 'all' && r.examId !== filterExamId) return false;
      if (filterClassId !== 'all' && r.classId !== filterClassId) return false;
      if (filterSubjectId !== 'all' && r.subjectId !== filterSubjectId) return false;
      if (q && !r.studentName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [results, filterExamId, filterClassId, filterSubjectId, searchQuery]);

  const handleExportExcel = async () => {
    if (filtered.length === 0) return;
    setExporting(true);
    try {
      const headerRow: Row = [
        { value: 'No', fontWeight: 'bold' },
        { value: 'Nama Siswa', fontWeight: 'bold' },
        { value: 'Kelas', fontWeight: 'bold' },
        { value: 'Mata Pelajaran', fontWeight: 'bold' },
        { value: 'Nama Ujian', fontWeight: 'bold' },
        { value: 'Jawaban Benar', fontWeight: 'bold' },
        { value: 'Nilai', fontWeight: 'bold' },
        { value: 'KKM', fontWeight: 'bold' },
        { value: 'Status Ketuntasan', fontWeight: 'bold' },
        { value: 'Waktu Pengerjaan', fontWeight: 'bold' },
      ];

      const dataRows: Row[] = filtered.map((r, idx) => [
        { type: Number, value: idx + 1 },
        { type: String, value: r.studentName },
        { type: String, value: r.className },
        { type: String, value: r.subjectName },
        { type: String, value: r.examTitle },
        { type: String, value: `${r.correctCount}/${r.totalQuestions}` },
        { type: Number, value: r.score },
        { type: Number, value: r.kkm },
        { type: String, value: r.passed ? 'TUNTAS' : 'BELUM TUNTAS' },
        { type: String, value: formatDuration(r.durationSeconds) },
      ]);

      await writeXlsxFile([headerRow, ...dataRows], {
        sheet: 'Hasil Ujian',
        columns: [
          { width: 6 },
          { width: 26 },
          { width: 14 },
          { width: 22 },
          { width: 28 },
          { width: 16 },
          { width: 10 },
          { width: 10 },
          { width: 18 },
          { width: 18 },
        ],
      }).toFile(`Rekap_Hasil_Ujian_${new Date().toISOString().slice(0, 10)}.xlsx`);
    } finally {
      setExporting(false);
    }
  };

  const handleExportPdf = () => {
    if (filtered.length === 0) return;
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    doc.setFontSize(14);
    doc.text(`LAPORAN HASIL UJIAN — ${schoolName}`, 14, 15);
    doc.setFontSize(10);
    doc.text(
      `UJIAN CERDAS · Tanggal Cetak: ${new Date().toLocaleDateString('id-ID')} · Total Peserta: ${filtered.length}`,
      14,
      21
    );

    autoTable(doc, {
      startY: 26,
      head: [
        [
          'No',
          'Nama Siswa',
          'Kelas',
          'Mata Pelajaran',
          'Nama Ujian',
          'Benar',
          'Nilai',
          'KKM',
          'Status',
          'Waktu',
        ],
      ],
      body: filtered.map((r, idx) => [
        idx + 1,
        r.studentName,
        r.className,
        r.subjectName,
        r.examTitle,
        `${r.correctCount}/${r.totalQuestions}`,
        r.score,
        r.kkm,
        r.passed ? 'TUNTAS' : 'BELUM TUNTAS',
        formatDuration(r.durationSeconds),
      ]),
      styles: { fontSize: 8.5, cellPadding: 2.5 },
      headStyles: { fillColor: [15, 41, 74] },
    });

    doc.save(`Laporan_Hasil_Ujian_${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  const handleDelete = async (id: string) => {
    await deleteExamResult(id);
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F294A] tracking-tight">Hasil Ujian</h1>
          <p className="text-sm text-slate-500 mt-1">
            Rekap nilai otomatis siswa berdasarkan KKM masing-masing ujian.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 no-print">
          <button
            type="button"
            disabled={filtered.length === 0 || exporting}
            onClick={() => void handleExportExcel()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#0F294A] bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Ekspor Excel
          </button>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportPdf}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F294A] hover:bg-blue-900 disabled:opacity-50 rounded-lg whitespace-nowrap"
          >
            <FileDown className="w-4 h-4" />
            Cetak Laporan PDF
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 no-print">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama siswa..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <select
          value={filterExamId}
          onChange={(e) => setFilterExamId(e.target.value)}
          className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
        >
          <option value="all">Semua Ujian</option>
          {exams.map((ex) => (
            <option key={ex.id} value={ex.id}>
              {ex.title}
            </option>
          ))}
        </select>

        <select
          value={filterClassId}
          onChange={(e) => setFilterClassId(e.target.value)}
          className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
        >
          <option value="all">Semua Kelas</option>
          {classes.map((cls) => (
            <option key={cls.id} value={cls.id}>
              {cls.name}
            </option>
          ))}
        </select>

        <select
          value={filterSubjectId}
          onChange={(e) => setFilterSubjectId(e.target.value)}
          className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
        >
          <option value="all">Semua Mata Pelajaran</option>
          {subjects.map((sub) => (
            <option key={sub.id} value={sub.id}>
              {sub.name}
            </option>
          ))}
        </select>
      </div>

      {/* Results Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <BarChart3 className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-600">
              Belum ada data hasil ujian yang sesuai filter.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-4 w-12">No</th>
                  <th className="py-3 px-4">Nama Siswa</th>
                  <th className="py-3 px-4">Kelas</th>
                  <th className="py-3 px-4">Mata Pelajaran</th>
                  <th className="py-3 px-4">Nama Ujian</th>
                  <th className="py-3 px-4 text-right">Benar</th>
                  <th className="py-3 px-4 text-right">Nilai</th>
                  <th className="py-3 px-4 text-right">KKM</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Waktu</th>
                  <th className="py-3 px-4 text-right no-print">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((res, idx) => (
                  <tr key={res.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 text-slate-500 tabular-nums">{idx + 1}</td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{res.studentName}</td>
                    <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{res.className}</td>
                    <td className="py-3 px-4 text-slate-700">{res.subjectName}</td>
                    <td className="py-3 px-4 text-slate-700">{res.examTitle}</td>
                    <td className="py-3 px-4 text-right text-slate-700 tabular-nums whitespace-nowrap">
                      {res.correctCount}/{res.totalQuestions}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-[#0F294A] tabular-nums">
                      {res.score}
                    </td>
                    <td className="py-3 px-4 text-right text-slate-500 tabular-nums">{res.kkm}</td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-block px-2 py-0.5 text-xs font-semibold border rounded ${
                          res.passed
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-red-50 text-red-700 border-red-200'
                        }`}
                      >
                        {res.passed ? 'TUNTAS' : 'BELUM TUNTAS'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDuration(res.durationSeconds)}
                    </td>
                    <td className="py-3 px-4 text-right no-print">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSelectedResult(res)}
                          className="p-1.5 text-slate-600 hover:text-[#2563EB] rounded"
                          aria-label={`Detail ${res.studentName}`}
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(res.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                          aria-label={`Hapus hasil ${res.studentName}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Detail Modal */}
      {selectedResult && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-[#0F294A]">Detail Hasil Siswa</h2>
              <button
                type="button"
                onClick={() => setSelectedResult(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <dl className="grid grid-cols-2 gap-y-3 gap-x-4 text-sm">
              <dt className="text-slate-500">Nama Siswa</dt>
              <dd className="font-semibold text-slate-900 text-right">{selectedResult.studentName}</dd>

              <dt className="text-slate-500">Kelas</dt>
              <dd className="font-medium text-slate-800 text-right">{selectedResult.className}</dd>

              <dt className="text-slate-500">Mata Pelajaran</dt>
              <dd className="font-medium text-slate-800 text-right">{selectedResult.subjectName}</dd>

              <dt className="text-slate-500">Nama Ujian</dt>
              <dd className="font-medium text-slate-800 text-right">{selectedResult.examTitle}</dd>

              <dt className="text-slate-500">Jumlah Soal</dt>
              <dd className="font-medium text-slate-800 text-right tabular-nums">
                {selectedResult.totalQuestions}
              </dd>

              <dt className="text-slate-500">Jawaban Benar</dt>
              <dd className="font-semibold text-emerald-700 text-right tabular-nums">
                {selectedResult.correctCount}
              </dd>

              <dt className="text-slate-500">Jawaban Salah</dt>
              <dd className="font-semibold text-red-600 text-right tabular-nums">
                {selectedResult.wrongCount}
              </dd>

              <dt className="text-slate-500">Waktu Pengerjaan</dt>
              <dd className="font-medium text-slate-800 text-right tabular-nums">
                {formatDuration(selectedResult.durationSeconds)}
              </dd>

              <dt className="text-slate-500">Nilai Akhir / KKM</dt>
              <dd className="font-bold text-[#0F294A] text-right tabular-nums">
                {selectedResult.score} / {selectedResult.kkm}
              </dd>
            </dl>

            <div
              className={`p-3 rounded-lg border text-center text-sm font-bold ${
                selectedResult.passed
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              Status: {selectedResult.passed ? 'TUNTAS' : 'BELUM TUNTAS'}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
