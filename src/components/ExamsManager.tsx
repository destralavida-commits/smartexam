import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Edit2,
  Plus,
  PowerOff,
  Rocket,
  Save,
  Trash2,
} from 'lucide-react';
import {
  createOrUpdateExam,
  deleteExam,
  updateExamStatus,
} from '../services/firestoreService';
import type {
  Exam,
  ExamStatus,
  QuestionBank,
  SchoolClass,
  Subject,
} from '../types/models';

interface ExamsManagerProps {
  classes: SchoolClass[];
  subjects: Subject[];
  banks: QuestionBank[];
  exams: Exam[];
  preselectedBank: QuestionBank | null;
  onClearPreselectedBank: () => void;
  onRefresh: () => Promise<void>;
}

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export const ExamsManager: React.FC<ExamsManagerProps> = ({
  classes,
  subjects,
  banks,
  exams,
  preselectedBank,
  onClearPreselectedBank,
  onRefresh,
}) => {
  const [showForm, setShowForm] = useState(false);
  const [editingExamId, setEditingExamId] = useState<string | undefined>(undefined);
  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [bankId, setBankId] = useState('');
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);
  const [kkm, setKkm] = useState(70);
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [startTime, setStartTime] = useState(() => toLocalDateTimeInput(new Date()));
  const [endTime, setEndTime] = useState(() =>
    toLocalDateTimeInput(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000))
  );
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeClasses = classes.filter((c) => c.isActive);
  const subjectBanks = subjectId ? banks.filter((b) => b.subjectId === subjectId) : banks;

  useEffect(() => {
    if (preselectedBank) {
      setShowForm(true);
      setEditingExamId(undefined);
      setTitle(`Ujian ${preselectedBank.title}`);
      setSubjectId(preselectedBank.subjectId);
      setBankId(preselectedBank.id);
      setSelectedClassIds(activeClasses.map((c) => c.id));
      onClearPreselectedBank();
    }
  }, [preselectedBank]);

  const openCreateForm = () => {
    const defaultSubjectId = subjects[0]?.id || '';
    const firstBank = banks.find((b) => b.subjectId === defaultSubjectId) || banks[0];
    setEditingExamId(undefined);
    setTitle('');
    setSubjectId(defaultSubjectId);
    setBankId(firstBank?.id || '');
    setSelectedClassIds(activeClasses.map((c) => c.id));
    setKkm(70);
    setDurationMinutes(60);
    setStartTime(toLocalDateTimeInput(new Date()));
    setEndTime(toLocalDateTimeInput(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)));
    setErrorMsg(null);
    setShowForm(true);
  };

  const openEditForm = (exam: Exam) => {
    setEditingExamId(exam.id);
    setTitle(exam.title);
    setSubjectId(exam.subjectId);
    setBankId(exam.bankId);
    setSelectedClassIds(exam.classIds);
    setKkm(exam.kkm);
    setDurationMinutes(exam.durationMinutes);
    setStartTime(exam.startTime);
    setEndTime(exam.endTime);
    setErrorMsg(null);
    setShowForm(true);
  };

  const toggleClass = (classId: string) => {
    setSelectedClassIds((prev) =>
      prev.includes(classId) ? prev.filter((id) => id !== classId) : [...prev, classId]
    );
  };

  const handleSaveExam = async (targetStatus: ExamStatus) => {
    setErrorMsg(null);
    const subject = subjects.find((s) => s.id === subjectId);
    const bank = banks.find((b) => b.id === bankId);
    if (!title.trim()) {
      setErrorMsg('Nama ujian wajib diisi.');
      return;
    }
    if (!subject) {
      setErrorMsg('Pilih mata pelajaran.');
      return;
    }
    if (!bank) {
      setErrorMsg('Pilih bank soal.');
      return;
    }
    if (selectedClassIds.length === 0) {
      setErrorMsg('Pilih minimal satu kelas peserta ujian.');
      return;
    }
    if (new Date(endTime).getTime() <= new Date(startTime).getTime()) {
      setErrorMsg('Waktu berakhir harus lebih lambat daripada waktu mulai.');
      return;
    }

    const chosenClasses = classes.filter((c) => selectedClassIds.includes(c.id));

    setSaving(true);
    try {
      await createOrUpdateExam({
        existingExamId: editingExamId,
        title: title.trim(),
        subjectId: subject.id,
        subjectName: subject.name,
        bankId: bank.id,
        bankTitle: bank.title,
        classIds: chosenClasses.map((c) => c.id),
        classNames: chosenClasses.map((c) => c.name),
        kkm: Number(kkm),
        durationMinutes: Number(durationMinutes),
        startTime,
        endTime,
        status: targetStatus,
      });
      await onRefresh();
      setShowForm(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan ujian.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (exam: Exam, nextStatus: ExamStatus) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await updateExamStatus(exam.id, nextStatus);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengubah status ujian.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (exam: Exam) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await deleteExam(exam.id);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus ujian.');
    } finally {
      setSaving(false);
    }
  };

  const statusBadge = (status: ExamStatus) => {
    if (status === 'active') {
      return (
        <span className="inline-block px-2.5 py-1 text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-md">
          Aktif
        </span>
      );
    }
    if (status === 'finished') {
      return (
        <span className="inline-block px-2.5 py-1 text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200 rounded-md">
          Selesai
        </span>
      );
    }
    return (
      <span className="inline-block px-2.5 py-1 text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200 rounded-md">
        Draft
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F294A] tracking-tight">Kelola Ujian</h1>
          <p className="text-sm text-slate-500 mt-1">
            Atur jadwal ujian, kelas peserta, KKM, durasi pengerjaan, dan penerbitan ujian.
          </p>
        </div>
        {!showForm && (
          <button
            type="button"
            onClick={openCreateForm}
            disabled={banks.length === 0 || activeClasses.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F294A] hover:bg-blue-900 disabled:opacity-50 rounded-lg transition-colors self-start whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Buat Ujian Baru
          </button>
        )}
      </div>

      {(banks.length === 0 || activeClasses.length === 0) && !showForm && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
          Pastikan sudah ada minimal 1 Kelas Aktif dan 1 Bank Soal sebelum membuat ujian baru.
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      {showForm && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <h2 className="text-lg font-bold text-[#0F294A]">
              {editingExamId ? 'Edit Pengaturan Ujian' : 'Buat Ujian Baru'}
            </h2>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              Tutup
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="exam-title" className="block text-sm font-medium text-slate-700">
                Nama Ujian
              </label>
              <input
                id="exam-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={160}
                placeholder="Contoh: Sumatif Tengah Semester Matematika"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="exam-subject" className="block text-sm font-medium text-slate-700">
                Mata Pelajaran
              </label>
              <select
                id="exam-subject"
                value={subjectId}
                onChange={(e) => {
                  const nextSub = e.target.value;
                  setSubjectId(nextSub);
                  const matchingBank = banks.find((b) => b.subjectId === nextSub);
                  if (matchingBank) setBankId(matchingBank.id);
                }}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="exam-bank" className="block text-sm font-medium text-slate-700">
                Pilih Bank Soal
              </label>
              <select
                id="exam-bank"
                value={bankId}
                onChange={(e) => setBankId(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {(subjectBanks.length > 0 ? subjectBanks : banks).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title} ({b.questionCount} soal)
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="exam-kkm" className="block text-sm font-medium text-slate-700">
                  KKM (0–100)
                </label>
                <input
                  id="exam-kkm"
                  type="number"
                  min={0}
                  max={100}
                  value={kkm}
                  onChange={(e) => setKkm(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="exam-duration"
                  className="block text-sm font-medium text-slate-700"
                >
                  Durasi (Menit)
                </label>
                <input
                  id="exam-duration"
                  type="number"
                  min={5}
                  max={360}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="exam-start" className="block text-sm font-medium text-slate-700">
                Tanggal &amp; Waktu Mulai
              </label>
              <input
                id="exam-start"
                type="datetime-local"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="exam-end" className="block text-sm font-medium text-slate-700">
                Tanggal &amp; Waktu Berakhir
              </label>
              <input
                id="exam-end"
                type="datetime-local"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {/* Class selection */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-700">
                Kelas yang Boleh Mengikuti Ujian
              </span>
              <button
                type="button"
                onClick={() =>
                  setSelectedClassIds(
                    selectedClassIds.length === activeClasses.length
                      ? []
                      : activeClasses.map((c) => c.id)
                  )
                }
                className="text-xs font-semibold text-[#2563EB] hover:underline"
              >
                {selectedClassIds.length === activeClasses.length
                  ? 'Batal Pilih Semua'
                  : 'Pilih Semua Kelas Aktif'}
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
              {activeClasses.map((cls) => {
                const checked = selectedClassIds.includes(cls.id);
                return (
                  <label
                    key={cls.id}
                    className={`flex items-center gap-2 px-3 py-2 text-xs font-medium border rounded-lg cursor-pointer transition-colors ${
                      checked
                        ? 'bg-blue-50 border-[#2563EB] text-[#0F294A]'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleClass(cls.id)}
                      className="rounded text-[#2563EB]"
                    />
                    <span className="truncate">{cls.name}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveExam('draft')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-lg"
            >
              <Save className="w-4 h-4" />
              Simpan Draft
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveExam('active')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 rounded-lg"
            >
              <Rocket className="w-4 h-4" />
              {saving ? 'Memproses...' : 'Terbitkan Ujian'}
            </button>
          </div>
        </div>
      )}

      {/* Exams List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <span className="text-sm font-bold text-[#0F294A]">Daftar Ujian</span>
          <span className="text-xs text-slate-500 tabular-nums">{exams.length} ujian</span>
        </div>

        {exams.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <ClipboardCheck className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-600">Belum ada ujian.</p>
            <p className="text-xs text-slate-400">
              Buat ujian dari Bank Soal yang sudah disiapkan agar siswa dapat mengerjakan secara online.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-5">Nama Ujian &amp; Mapel</th>
                  <th className="py-3 px-5">Kelas Peserta</th>
                  <th className="py-3 px-5 text-right">Soal / Durasi / KKM</th>
                  <th className="py-3 px-5">Jadwal</th>
                  <th className="py-3 px-5">Status</th>
                  <th className="py-3 px-5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {exams.map((exam) => (
                  <tr key={exam.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-5">
                      <p className="font-semibold text-slate-900">{exam.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {exam.subjectName} · {exam.bankTitle}
                      </p>
                    </td>
                    <td className="py-3.5 px-5 text-xs text-slate-700 max-w-xs">
                      {exam.classNames.join(', ')}
                    </td>
                    <td className="py-3.5 px-5 text-right text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {exam.questionCount} soal · {exam.durationMinutes} mnt · KKM {exam.kkm}
                    </td>
                    <td className="py-3.5 px-5 text-xs text-slate-500 whitespace-nowrap">
                      <div>Mulai: {exam.startTime.replace('T', ' ')}</div>
                      <div>Akhir: {exam.endTime.replace('T', ' ')}</div>
                    </td>
                    <td className="py-3.5 px-5">{statusBadge(exam.status)}</td>
                    <td className="py-3.5 px-5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {exam.status !== 'active' ? (
                          <button
                            type="button"
                            onClick={() => void handleQuickStatus(exam, 'active')}
                            disabled={saving}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-md whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Terbitkan
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleQuickStatus(exam, 'finished')}
                            disabled={saving}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-md whitespace-nowrap"
                          >
                            <PowerOff className="w-3.5 h-3.5" />
                            Nonaktifkan
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditForm(exam)}
                          className="p-1.5 text-slate-600 hover:text-[#2563EB] hover:bg-blue-50 rounded-md"
                          aria-label={`Edit ${exam.title}`}
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(exam)}
                          disabled={saving}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md"
                          aria-label={`Hapus ${exam.title}`}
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
    </div>
  );
};
