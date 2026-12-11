import React, { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Save,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../lib/firebase';
import {
  approveAccessRequest,
  deleteAccessRequest,
  listAccessRequests,
  listAdminUsers,
  registerAdminUser,
  rejectAccessRequest,
  removeAdminUser,
  saveSchoolSettings,
} from '../services/firestoreService';
import type { AccessRequest, SchoolSetting } from '../types/models';

interface SettingsManagerProps {
  schoolSetting: SchoolSetting;
  onRefresh: () => Promise<void>;
}

export const SettingsManager: React.FC<SettingsManagerProps> = ({
  schoolSetting,
  onRefresh,
}) => {
  const { user } = useAuth();
  const [schoolName, setSchoolName] = useState(schoolSetting.schoolName);
  const [academicYear, setAcademicYear] = useState(schoolSetting.academicYear);
  const [principalName, setPrincipalName] = useState(schoolSetting.principalName || '');
  const [savingSchool, setSavingSchool] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [adminList, setAdminList] = useState<
    Array<{ uid: string; email: string; displayName: string; role: string }>
  >([]);
  const [requests, setRequests] = useState<AccessRequest[]>([]);
  const [processingUid, setProcessingUid] = useState<string | null>(null);

  const [newUid, setNewUid] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [addingAdmin, setAddingAdmin] = useState(false);

  const loadUsersAndRequests = async () => {
    const [admins, reqs] = await Promise.all([
      listAdminUsers().catch(() => []),
      listAccessRequests().catch(() => []),
    ]);
    setAdminList(admins);
    setRequests(reqs);
  };

  useEffect(() => {
    setSchoolName(schoolSetting.schoolName);
    setAcademicYear(schoolSetting.academicYear);
    setPrincipalName(schoolSetting.principalName || '');
  }, [schoolSetting]);

  useEffect(() => {
    void loadUsersAndRequests();
  }, []);

  const handleSaveSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSchool(true);
    setSavedMsg(null);
    try {
      await saveSchoolSettings({ schoolName, academicYear, principalName });
      await onRefresh();
      setSavedMsg('Pengaturan sekolah berhasil disimpan.');
    } finally {
      setSavingSchool(false);
    }
  };

  const handleApprove = async (req: AccessRequest) => {
    if (!user) return;
    setProcessingUid(req.uid);
    setSavedMsg(null);
    try {
      await approveAccessRequest(req, user.uid);
      await loadUsersAndRequests();
      setSavedMsg(`Akses admin untuk ${req.email} telah disetujui.`);
    } finally {
      setProcessingUid(null);
    }
  };

  const handleReject = async (req: AccessRequest) => {
    if (!user) return;
    setProcessingUid(req.uid);
    setSavedMsg(null);
    try {
      await rejectAccessRequest(req.uid, user.uid);
      await loadUsersAndRequests();
      setSavedMsg(`Permintaan akses untuk ${req.email} ditolak.`);
    } finally {
      setProcessingUid(null);
    }
  };

  const handleDeleteRequest = async (uid: string) => {
    setProcessingUid(uid);
    try {
      await deleteAccessRequest(uid);
      await loadUsersAndRequests();
    } finally {
      setProcessingUid(null);
    }
  };

  const handleRemoveAdmin = async (adm: { uid: string; email: string }) => {
    setProcessingUid(adm.uid);
    setSavedMsg(null);
    try {
      await removeAdminUser(adm.uid);
      await loadUsersAndRequests();
      setSavedMsg(`Akses admin untuk ${adm.email} telah dicabut.`);
    } finally {
      setProcessingUid(null);
    }
  };

  const handleRegisterAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUid.trim() || !newEmail.trim() || !newDisplayName.trim()) return;
    setAddingAdmin(true);
    setSavedMsg(null);
    try {
      await registerAdminUser({
        uid: newUid.trim(),
        email: newEmail.trim(),
        displayName: newDisplayName.trim(),
      });
      setNewUid('');
      setNewEmail('');
      setNewDisplayName('');
      await loadUsersAndRequests();
      setSavedMsg('Akun admin berhasil ditambahkan.');
    } finally {
      setAddingAdmin(false);
    }
  };

  const pendingRequests = requests.filter((r) => r.status === 'pending');
  const reviewedRequests = requests.filter((r) => r.status !== 'pending');

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-[#0F294A] tracking-tight">Pengaturan</h1>
        <p className="text-sm text-slate-500 mt-1">
          Kelola identitas sekolah, persetujuan login akun Google lain, dan daftar admin aktif.
        </p>
      </div>

      {savedMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
          {savedMsg}
        </div>
      )}

      {/* School Info Form */}
      <form
        onSubmit={handleSaveSchool}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
      >
        <h2 className="text-base font-bold text-[#0F294A]">Identitas Sekolah</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="setting-school" className="block text-sm font-medium text-slate-700">
              Nama Sekolah
            </label>
            <input
              id="setting-school"
              type="text"
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              maxLength={160}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
              required
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="setting-year" className="block text-sm font-medium text-slate-700">
              Tahun Pelajaran
            </label>
            <input
              id="setting-year"
              type="text"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              maxLength={32}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
              required
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="setting-principal" className="block text-sm font-medium text-slate-700">
            Nama Kepala Sekolah / Penanggung Jawab (Opsional)
          </label>
          <input
            id="setting-principal"
            type="text"
            value={principalName}
            onChange={(e) => setPrincipalName(e.target.value)}
            maxLength={120}
            className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <div className="pt-2">
          <button
            type="submit"
            disabled={savingSchool}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F294A] hover:bg-blue-900 disabled:opacity-60 rounded-lg"
          >
            <Save className="w-4 h-4" />
            {savingSchool ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </div>
      </form>

      {/* Google Account Approval Queue */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-[#2563EB]" />
            <h2 className="text-base font-bold text-[#0F294A]">
              Persetujuan Login Akun Google
            </h2>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            {pendingRequests.length} menunggu
          </span>
        </div>

        <p className="text-xs text-slate-500 leading-relaxed">
          Guru atau operator lain yang masuk menggunakan akun Google akan muncul di daftar ini.
          Setujui permintaan agar mereka dapat mengakses dashboard admin.
        </p>

        {pendingRequests.length === 0 ? (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-500">
            Tidak ada permintaan akses yang sedang menunggu persetujuan.
          </div>
        ) : (
          <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
            {pendingRequests.map((req) => (
              <div
                key={req.uid}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    {req.displayName}
                  </p>
                  <p className="text-xs text-slate-500 truncate">{req.email}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={processingUid === req.uid}
                    onClick={() => void handleApprove(req)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Setujui
                  </button>
                  <button
                    type="button"
                    disabled={processingUid === req.uid}
                    onClick={() => void handleReject(req)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 disabled:opacity-60 rounded-lg"
                  >
                    <X className="w-3.5 h-3.5" />
                    Tolak
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {reviewedRequests.length > 0 && (
          <div className="space-y-2 pt-2">
            <p className="text-xs font-semibold text-slate-500">Riwayat Permintaan</p>
            <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
              {reviewedRequests.map((req) => (
                <div
                  key={req.uid}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-slate-800">{req.displayName}</span>
                    <span className="text-slate-400 mx-2">·</span>
                    <span className="text-slate-500">{req.email}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-2 py-0.5 font-medium border rounded ${
                        req.status === 'approved'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-red-50 text-red-700 border-red-200'
                      }`}
                    >
                      {req.status === 'approved' ? 'Disetujui' : 'Ditolak'}
                    </span>
                    <button
                      type="button"
                      disabled={processingUid === req.uid}
                      onClick={() => void handleDeleteRequest(req.uid)}
                      className="p-1 text-slate-400 hover:text-red-600 rounded"
                      aria-label={`Hapus riwayat ${req.email}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Admin Accounts */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#2563EB]" />
          <h2 className="text-base font-bold text-[#0F294A]">Akun Admin Aktif</h2>
        </div>

        <p className="text-xs text-slate-500 leading-relaxed">
          Anda sedang masuk sebagai <strong>{user?.email}</strong> (UID:{' '}
          <span className="font-mono">{user?.uid}</span>). Untuk akun Email &amp; Password khusus
          sekolah, aktifkan Email/Password di Firebase Console lalu daftarkan UID-nya di bawah.
        </p>

        {adminList.length > 0 && (
          <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
            {adminList.map((adm) => {
              const isPrimary =
                adm.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() ||
                adm.uid === user?.uid;
              return (
                <div
                  key={adm.uid}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-900">{adm.displayName}</span>
                    <span className="text-slate-400 mx-2">·</span>
                    <span className="text-slate-600">{adm.email}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-slate-400 hidden sm:inline">{adm.uid}</span>
                    {!isPrimary && (
                      <button
                        type="button"
                        disabled={processingUid === adm.uid}
                        onClick={() => void handleRemoveAdmin(adm)}
                        className="p-1 text-slate-400 hover:text-red-600 rounded"
                        title="Cabut akses admin"
                        aria-label={`Cabut akses ${adm.email}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <form onSubmit={handleRegisterAdmin} className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          <input
            type="text"
            value={newUid}
            onChange={(e) => setNewUid(e.target.value)}
            placeholder="UID Firebase Auth"
            className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
          />
          <input
            type="email"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="Email admin"
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={newDisplayName}
              onChange={(e) => setNewDisplayName(e.target.value)}
              placeholder="Nama guru/admin"
              className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <button
              type="submit"
              disabled={addingAdmin}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg shrink-0"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Tambah
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
