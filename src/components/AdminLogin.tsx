import React, { useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandLogo } from './BrandLogo';

interface AdminLoginProps {
  onGoToStudent: () => void;
}

export const AdminLogin: React.FC<AdminLoginProps> = ({ onGoToStudent }) => {
  const {
    user,
    isAdmin,
    adminChecked,
    accessStatus,
    refreshAccessStatus,
    loginWithEmail,
    loginWithGoogle,
    logout,
  } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!email.trim() || !password) {
      setErrorMsg('Email dan kata sandi wajib diisi.');
      return;
    }
    setSubmitting(true);
    try {
      await loginWithEmail(email, password);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        setErrorMsg('Email atau kata sandi salah. Periksa kembali akun admin Anda.');
      } else if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
        setErrorMsg(
          'Login Email/Password belum diaktifkan di Firebase Console. Aktifkan di Authentication > Sign-in method > Email/Password atau gunakan tombol Masuk dengan Google.'
        );
      } else if (code === 'auth/too-many-requests') {
        setErrorMsg('Terlalu banyak percobaan login. Silakan tunggu beberapa saat.');
      } else {
        setErrorMsg('Gagal masuk ke dashboard admin. Silakan coba lagi.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await loginWithGoogle();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code !== 'auth/popup-closed-by-user') {
        setErrorMsg('Gagal masuk dengan akun Google. Pastikan pop-up browser diizinkan.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckApproval = async () => {
    setCheckingStatus(true);
    try {
      await refreshAccessStatus();
    } finally {
      setCheckingStatus(false);
    }
  };

  if (user && adminChecked && !isAdmin) {
    const isRejected = accessStatus === 'rejected';
    const isPending = accessStatus === 'pending';

    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8 space-y-6">
          <BrandLogo size="md" showSubtitle />

          {isRejected ? (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg space-y-2">
              <div className="flex items-center gap-2 text-red-800 font-semibold text-sm">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Permintaan Akses Ditolak</span>
              </div>
              <p className="text-xs text-red-700 leading-relaxed">
                Permintaan akses admin untuk akun <span className="font-semibold">{user.email}</span>{' '}
                belum disetujui oleh admin utama sekolah.
              </p>
            </div>
          ) : isPending ? (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg space-y-2">
              <div className="flex items-center gap-2 text-amber-900 font-semibold text-sm">
                <Clock className="w-4 h-4 shrink-0" />
                <span>Menunggu Persetujuan Admin</span>
              </div>
              <p className="text-xs text-amber-800 leading-relaxed">
                Akun <span className="font-semibold">{user.email}</span> telah tercatat dan sedang
                menunggu persetujuan dari admin utama di menu <strong>Pengaturan</strong>.
              </p>
            </div>
          ) : (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg space-y-2">
              <div className="flex items-center gap-2 text-red-800 font-semibold text-sm">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Akun Belum Terdaftar Sebagai Admin</span>
              </div>
              <p className="text-xs text-red-700 leading-relaxed">
                Akun <span className="font-semibold">{user.email}</span> belum terdaftar sebagai
                admin sekolah di sistem. Hubungi admin utama untuk menyetujui akses UID{' '}
                <span className="font-mono">{user.uid}</span>.
              </p>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="button"
              disabled={checkingStatus}
              onClick={() => void handleCheckApproval()}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${checkingStatus ? 'animate-spin' : ''}`} />
              Periksa Status
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#0F294A] bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Keluar
            </button>
            <button
              type="button"
              onClick={onGoToStudent}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
            >
              Portal Siswa
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <BrandLogo size="sm" />
          <button
            type="button"
            onClick={onGoToStudent}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-[#0F294A] transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Halaman Siswa
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8 space-y-6">
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-[#0F294A] tracking-tight">
              Login Admin &amp; Guru
            </h1>
            <p className="text-sm text-slate-500">
              Masuk untuk mengelola kelas, bank soal PDF, jadwal ujian, dan rekap nilai siswa.
            </p>
          </div>

          {errorMsg && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 leading-relaxed">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleEmailLogin} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="admin-email" className="block text-sm font-medium text-slate-700">
                Email Admin
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@sekolah.sch.id"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="admin-password" className="block text-sm font-medium text-slate-700">
                Kata Sandi
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#0F294A] hover:bg-blue-900 disabled:opacity-60 rounded-lg transition-colors"
            >
              {submitting ? 'Memeriksa Akun...' : 'Masuk Dashboard'}
            </button>
          </form>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-white px-3 text-slate-400">atau</span>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleGoogleLogin()}
            className="w-full py-2.5 px-4 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors flex items-center justify-center gap-2.5"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.5 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.14H1.02v3.14C3.05 21.2 7.21 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.03 14.03c-.25-.74-.39-1.53-.39-2.34 0-.81.14-1.6.39-2.34V6.21H1.02A11.98 11.98 0 0 0 0 11.69c0 1.93.46 3.76 1.02 5.48l4.01-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.8 1.02 6.86l4.01 3.14C6.01 7.05 8.76 4.75 12 4.75Z"
              />
            </svg>
            Masuk dengan Google (Admin)
          </button>

          <p className="text-xs text-slate-400 text-center leading-relaxed">
            Akses admin bersifat terbatas. Siswa dapat langsung mengikuti ujian melalui Halaman Siswa
            tanpa perlu login.
          </p>
        </div>
      </main>
    </div>
  );
};
