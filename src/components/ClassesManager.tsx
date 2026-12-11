import React, { useState } from 'react';
import { Edit2, Plus, Power, Trash2, Users } from 'lucide-react';
import { createClass, deleteClass, updateClass } from '../services/firestoreService';
import type { SchoolClass } from '../types/models';

interface ClassesManagerProps {
  classes: SchoolClass[];
  onRefresh: () => Promise<void>;
}

export const ClassesManager: React.FC<ClassesManagerProps> = ({ classes, onRefresh }) => {
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmed = newName.trim();
    if (!trimmed) return;
    setSaving(true);
    try {
      await createClass(trimmed);
      setNewName('');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menambahkan kelas.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (id: string) => {
    const trimmed = editingName.trim();
    if (!trimmed) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await updateClass(id, { name: trimmed });
      setEditingId(null);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui kelas.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (cls: SchoolClass) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await updateClass(cls.id, { isActive: !cls.isActive });
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengubah status kelas.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (cls: SchoolClass) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await deleteClass(cls.id);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus kelas.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F294A] tracking-tight">Data Kelas</h1>
        <p className="text-sm text-slate-500 mt-1">
          Kelola daftar kelas secara dinamis sesuai rombongan belajar di sekolah Anda.
        </p>
      </div>

      {errorMsg && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      {/* Add Class Form */}
      <form
        onSubmit={handleCreate}
        className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
      >
        <div className="flex-1 space-y-1.5">
          <label htmlFor="class-name-input" className="block text-sm font-medium text-slate-700">
            Nama Kelas Baru
          </label>
          <input
            id="class-name-input"
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            maxLength={64}
            placeholder="Contoh: Kelas 1A, Kelas 4B, Kelas 6A"
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            required
          />
        </div>
        <button
          type="submit"
          disabled={saving || !newName.trim()}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F294A] hover:bg-blue-900 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Tambah Kelas
        </button>
      </form>

      {/* Class Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <span className="text-sm font-bold text-[#0F294A]">Daftar Kelas</span>
          <span className="text-xs text-slate-500 tabular-nums">{classes.length} kelas</span>
        </div>

        {classes.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Users className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-600">Belum ada data kelas.</p>
            <p className="text-xs text-slate-400">
              Tambahkan kelas pertama di formulir atas agar siswa dapat memilih kelasnya.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-5 w-14">No</th>
                  <th className="py-3 px-5">Nama Kelas</th>
                  <th className="py-3 px-5 w-36">Status</th>
                  <th className="py-3 px-5 text-right w-56">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {classes.map((cls, idx) => (
                  <tr key={cls.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-5 text-slate-500 tabular-nums">{idx + 1}</td>
                    <td className="py-3 px-5 font-medium text-slate-900">
                      {editingId === cls.id ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            maxLength={64}
                            className="px-2.5 py-1.5 text-sm border border-blue-400 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveEdit(cls.id)}
                            disabled={saving}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-md"
                          >
                            Simpan
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        cls.name
                      )}
                    </td>
                    <td className="py-3 px-5">
                      <span
                        className={`inline-block px-2.5 py-1 text-xs font-medium rounded-md border ${
                          cls.isActive
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {cls.isActive ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="py-3 px-5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleToggleActive(cls)}
                          disabled={saving}
                          title={cls.isActive ? 'Nonaktifkan Kelas' : 'Aktifkan Kelas'}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors"
                        >
                          <Power className="w-3.5 h-3.5" />
                          {cls.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(cls.id);
                            setEditingName(cls.name);
                          }}
                          className="p-1.5 text-slate-600 hover:text-[#2563EB] hover:bg-blue-50 rounded-md transition-colors"
                          aria-label={`Edit ${cls.name}`}
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(cls)}
                          disabled={saving}
                          className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                          aria-label={`Hapus ${cls.name}`}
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
