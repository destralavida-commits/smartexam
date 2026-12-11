import React, { useState } from 'react';
import { BookOpen, Edit2, Plus, Trash2 } from 'lucide-react';
import { createSubject, deleteSubject, updateSubject } from '../services/firestoreService';
import type { Subject } from '../types/models';

interface SubjectsManagerProps {
  subjects: Subject[];
  onRefresh: () => Promise<void>;
}

export const SubjectsManager: React.FC<SubjectsManagerProps> = ({ subjects, onRefresh }) => {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editCode, setEditCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!name.trim()) return;
    const autoCode =
      code.trim() ||
      name
        .trim()
        .split(/\s+/)
        .map((w) => w[0])
        .join('')
        .toUpperCase()
        .slice(0, 6) ||
      'MP';

    setSaving(true);
    try {
      await createSubject(name.trim(), autoCode);
      setName('');
      setCode('');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menambahkan mata pelajaran.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (id: string) => {
    if (!editName.trim() || !editCode.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await updateSubject(id, editName.trim(), editCode.trim());
      setEditingId(null);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui mata pelajaran.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (subject: Subject) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await deleteSubject(subject.id);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus mata pelajaran.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F294A] tracking-tight">Mata Pelajaran</h1>
        <p className="text-sm text-slate-500 mt-1">
          Kelola daftar mata pelajaran SD seperti Bahasa Indonesia, Matematika, IPAS, PJOK, dan lainnya.
        </p>
      </div>

      {errorMsg && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      <form
        onSubmit={handleCreate}
        className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
      >
        <div className="sm:col-span-6 space-y-1.5">
          <label htmlFor="subject-name" className="block text-sm font-medium text-slate-700">
            Nama Mata Pelajaran
          </label>
          <input
            id="subject-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={100}
            placeholder="Contoh: Matematika, Bahasa Indonesia, IPAS"
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            required
          />
        </div>

        <div className="sm:col-span-3 space-y-1.5">
          <label htmlFor="subject-code" className="block text-sm font-medium text-slate-700">
            Kode Singkat
          </label>
          <input
            id="subject-code"
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            maxLength={24}
            placeholder="Contoh: MTK"
            className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="sm:col-span-3">
          <button
            type="submit"
            disabled={saving || !name.trim()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F294A] hover:bg-blue-900 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Tambah Mapel
          </button>
        </div>
      </form>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <span className="text-sm font-bold text-[#0F294A]">Daftar Mata Pelajaran</span>
          <span className="text-xs text-slate-500 tabular-nums">{subjects.length} mapel</span>
        </div>

        {subjects.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <BookOpen className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-600">Belum ada mata pelajaran.</p>
            <p className="text-xs text-slate-400">
              Tambahkan mata pelajaran terlebih dahulu sebelum mengunggah soal PDF.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-5 w-14">No</th>
                  <th className="py-3 px-5 w-32">Kode</th>
                  <th className="py-3 px-5">Nama Mata Pelajaran</th>
                  <th className="py-3 px-5 text-right w-36">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {subjects.map((sub, idx) => (
                  <tr key={sub.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-5 text-slate-500 tabular-nums">{idx + 1}</td>
                    <td className="py-3 px-5 font-mono text-xs font-semibold text-[#2563EB]">
                      {editingId === sub.id ? (
                        <input
                          type="text"
                          value={editCode}
                          onChange={(e) => setEditCode(e.target.value.toUpperCase())}
                          maxLength={24}
                          className="w-24 px-2 py-1 text-xs font-mono border border-blue-400 rounded-md"
                        />
                      ) : (
                        sub.code
                      )}
                    </td>
                    <td className="py-3 px-5 font-medium text-slate-900">
                      {editingId === sub.id ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            maxLength={100}
                            className="flex-1 px-2.5 py-1.5 text-sm border border-blue-400 rounded-md"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveEdit(sub.id)}
                            disabled={saving}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-[#2563EB] rounded-md"
                          >
                            Simpan
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-2 py-1.5 text-xs text-slate-600"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        sub.name
                      )}
                    </td>
                    <td className="py-3 px-5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(sub.id);
                            setEditName(sub.name);
                            setEditCode(sub.code);
                          }}
                          className="p-1.5 text-slate-600 hover:text-[#2563EB] hover:bg-blue-50 rounded-md"
                          aria-label={`Edit ${sub.name}`}
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(sub)}
                          disabled={saving}
                          className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md"
                          aria-label={`Hapus ${sub.name}`}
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
