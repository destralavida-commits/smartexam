import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileText,
  FileUp,
  ImagePlus,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  addBankQuestion,
  deleteBankQuestion,
  deleteQuestionBank,
  listBankQuestions,
  saveNewQuestionBank,
  updateBankQuestion,
  uploadPdfFile,
  uploadQuestionImage,
} from '../services/firestoreService';
import type {
  AnswerOption,
  BankQuestionItem,
  DraftQuestion,
  QuestionBank,
  Subject,
} from '../types/models';
import { extractPdfQuestions, type ExtractedPageImage } from '../utils/pdfParser';

interface QuestionBanksManagerProps {
  subjects: Subject[];
  banks: QuestionBank[];
  onRefresh: () => Promise<void>;
  onCreateExamFromBank: (bank: QuestionBank) => void;
}

export const QuestionBanksManager: React.FC<QuestionBanksManagerProps> = ({
  subjects,
  banks,
  onRefresh,
  onCreateExamFromBank,
}) => {
  const [mode, setMode] = useState<'list' | 'import' | 'edit'>('list');
  const [filterSubjectId, setFilterSubjectId] = useState<string>('all');

  // Import PDF state
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(subjects[0]?.id || '');
  const [bankTitle, setBankTitle] = useState('');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [scannedError, setScannedError] = useState<string | null>(null);
  const [rawText, setRawText] = useState('');
  const [showRawText, setShowRawText] = useState(false);
  const [extractedImages, setExtractedImages] = useState<ExtractedPageImage[]>([]);
  const [parseNotes, setParseNotes] = useState<string[]>([]);
  const [draftQuestions, setDraftQuestions] = useState<DraftQuestion[]>([]);
  const [savingBank, setSavingBank] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  // Edit Existing Bank state
  const [activeBank, setActiveBank] = useState<QuestionBank | null>(null);
  const [bankItems, setBankItems] = useState<BankQuestionItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [editSavingId, setEditSavingId] = useState<string | null>(null);
  const [editMessage, setEditMessage] = useState<string | null>(null);

  const filteredBanks =
    filterSubjectId === 'all'
      ? banks
      : banks.filter((b) => b.subjectId === filterSubjectId);

  const startImportFlow = () => {
    setMode('import');
    setSelectedSubjectId(subjects[0]?.id || '');
    setBankTitle('');
    setPdfFile(null);
    setScannedError(null);
    setRawText('');
    setShowRawText(false);
    setExtractedImages([]);
    setParseNotes([]);
    setDraftQuestions([]);
    setImportError(null);
  };

  const startManualBlankDraft = () => {
    setDraftQuestions((prev) => [
      ...prev,
      {
        tempId: `manual_${Date.now()}_${prev.length + 1}`,
        order: prev.length + 1,
        questionText: '',
        optionA: '',
        optionB: '',
        optionC: '',
        optionD: '',
        correctAnswer: '',
        warnings: ['Soal baru — lengkapi teks, pilihan, dan kunci jawaban'],
      },
    ]);
  };

  const handlePdfSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPdfFile(file);
    if (!bankTitle.trim()) {
      setBankTitle(file.name.replace(/\.pdf$/i, ''));
    }
    setExtracting(true);
    setScannedError(null);
    setImportError(null);
    setParseNotes([]);

    try {
      const result = await extractPdfQuestions(file);
      setRawText(result.rawText);
      setExtractedImages(result.extractedImages);
      setParseNotes(result.parseNotes);

      if (result.isScannedOrEmpty) {
        setScannedError(
          'Dokumen PDF ini berupa hasil scan atau gambar dan belum mengandung teks yang dapat diekstrak. Silakan gunakan PDF berbasis teks.'
        );
        setDraftQuestions([]);
      } else {
        setDraftQuestions(result.questions);
        if (result.questions.length === 0) {
          setShowRawText(true);
        }
      }
    } catch (err) {
      setImportError(
        err instanceof Error
          ? `Gagal membaca PDF: ${err.message}`
          : 'Gagal mengekstrak file PDF. Pastikan file PDF valid.'
      );
    } finally {
      setExtracting(false);
    }
  };

  const updateDraftField = (
    tempId: string,
    field: keyof DraftQuestion,
    value: string
  ) => {
    setDraftQuestions((prev) =>
      prev.map((q) => {
        if (q.tempId !== tempId) return q;
        const updated = { ...q, [field]: value };
        const warnings: string[] = [];
        if (!updated.questionText.trim()) warnings.push('Teks soal kosong');
        if (!updated.optionA.trim()) warnings.push('Pilihan A belum lengkap');
        if (!updated.optionB.trim()) warnings.push('Pilihan B belum lengkap');
        if (!updated.optionC.trim()) warnings.push('Pilihan C belum lengkap');
        if (!updated.optionD.trim()) warnings.push('Pilihan D belum lengkap');
        if (!updated.correctAnswer) warnings.push('Kunci jawaban wajib dipilih manual');
        updated.warnings = warnings;
        return updated;
      })
    );
  };

  const removeDraftQuestion = (tempId: string) => {
    setDraftQuestions((prev) =>
      prev
        .filter((q) => q.tempId !== tempId)
        .map((q, idx) => ({ ...q, order: idx + 1 }))
    );
  };

  const handleDraftImageUpload = async (tempId: string, file: File) => {
    try {
      const url = await uploadQuestionImage(file, 'draft', tempId);
      updateDraftField(tempId, 'imageUrl', url);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Gagal mengunggah gambar soal.');
    }
  };

  const handleSaveBank = async () => {
    setImportError(null);
    const subject = subjects.find((s) => s.id === selectedSubjectId);
    if (!subject) {
      setImportError('Pilih mata pelajaran terlebih dahulu.');
      return;
    }
    if (!bankTitle.trim()) {
      setImportError('Masukkan judul Bank Soal.');
      return;
    }
    if (draftQuestions.length === 0) {
      setImportError('Tambahkan minimal 1 soal sebelum menyimpan ke Bank Soal.');
      return;
    }

    for (let i = 0; i < draftQuestions.length; i++) {
      const q = draftQuestions[i];
      if (
        !q.questionText.trim() ||
        !q.optionA.trim() ||
        !q.optionB.trim() ||
        !q.optionC.trim() ||
        !q.optionD.trim()
      ) {
        setImportError(`Soal nomor ${i + 1} belum lengkap (teks soal dan pilihan A-D wajib diisi).`);
        return;
      }
      if (!q.correctAnswer) {
        setImportError(`Kunci jawaban pada soal nomor ${i + 1} belum dipilih.`);
        return;
      }
    }

    setSavingBank(true);
    try {
      let pdfMeta = { url: '', fileName: pdfFile?.name || '' };
      if (pdfFile) {
        const uploaded = await uploadPdfFile(pdfFile, subject.id);
        pdfMeta = { url: uploaded.url, fileName: uploaded.fileName };
      }

      await saveNewQuestionBank({
        title: bankTitle.trim(),
        subjectId: subject.id,
        subjectName: subject.name,
        pdfFileName: pdfMeta.fileName,
        pdfUrl: pdfMeta.url,
        questions: draftQuestions,
      });

      await onRefresh();
      setMode('list');
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Gagal menyimpan Bank Soal.');
    } finally {
      setSavingBank(false);
    }
  };

  const openBankEditor = async (bank: QuestionBank) => {
    setActiveBank(bank);
    setMode('edit');
    setLoadingItems(true);
    setEditMessage(null);
    try {
      const items = await listBankQuestions(bank.id);
      setBankItems(items);
    } finally {
      setLoadingItems(false);
    }
  };

  const handleUpdateItem = async (item: BankQuestionItem) => {
    if (!activeBank) return;
    if (
      !item.questionText.trim() ||
      !item.optionA.trim() ||
      !item.optionB.trim() ||
      !item.optionC.trim() ||
      !item.optionD.trim()
    ) {
      setEditMessage(`Soal nomor ${item.order} tidak boleh memiliki pilihan yang kosong.`);
      return;
    }
    setEditSavingId(item.id);
    setEditMessage(null);
    try {
      await updateBankQuestion(activeBank.id, item);
      setEditMessage(`Perubahan soal nomor ${item.order} berhasil disimpan.`);
    } catch (err) {
      setEditMessage(err instanceof Error ? err.message : 'Gagal menyimpan perubahan soal.');
    } finally {
      setEditSavingId(null);
    }
  };

  const handleDeleteItem = async (item: BankQuestionItem) => {
    if (!activeBank) return;
    setEditSavingId(item.id);
    try {
      const nextCount = bankItems.length - 1;
      await deleteBankQuestion(activeBank.id, item.id, nextCount);
      setBankItems((prev) => prev.filter((x) => x.id !== item.id));
      await onRefresh();
    } finally {
      setEditSavingId(null);
    }
  };

  const handleAddBlankItemToBank = async () => {
    if (!activeBank) return;
    const nextOrder =
      bankItems.length > 0 ? Math.max(...bankItems.map((i) => i.order)) + 1 : 1;
    setEditSavingId('new');
    try {
      await addBankQuestion(
        activeBank.id,
        {
          order: nextOrder,
          questionText: 'Tulis pertanyaan baru di sini...',
          optionA: 'Pilihan A',
          optionB: 'Pilihan B',
          optionC: 'Pilihan C',
          optionD: 'Pilihan D',
          correctAnswer: 'A',
        },
        bankItems.length + 1
      );
      const updated = await listBankQuestions(activeBank.id);
      setBankItems(updated);
      await onRefresh();
    } finally {
      setEditSavingId(null);
    }
  };

  const handleDeleteBank = async (bank: QuestionBank) => {
    await deleteQuestionBank(bank.id);
    await onRefresh();
  };

  if (mode === 'import') {
    const incompleteCount = draftQuestions.filter((q) => q.warnings.length > 0).length;

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#0F294A] tracking-tight">
              Upload &amp; Konversi Soal PDF
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Ekstrak soal pilihan ganda dari PDF secara offline, periksa setiap soal, lalu tentukan kunci jawabannya.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMode('list')}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg self-start"
          >
            Kembali ke Bank Soal
          </button>
        </div>

        {/* Step 1: Subject, Title, PDF File */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="import-subject" className="block text-sm font-medium text-slate-700">
                1. Pilih Mata Pelajaran
              </label>
              <select
                id="import-subject"
                value={selectedSubjectId}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {subjects.length === 0 && <option value="">Belum ada mata pelajaran</option>}
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name} ({sub.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="import-title" className="block text-sm font-medium text-slate-700">
                2. Nama Bank Soal
              </label>
              <input
                id="import-title"
                type="text"
                value={bankTitle}
                onChange={(e) => setBankTitle(e.target.value)}
                maxLength={160}
                placeholder="Contoh: PTS Matematika Kelas 4 Semester 1"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-700">
              3. Unggah File PDF Soal (Berbasis Teks)
            </label>
            <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-xl p-6 cursor-pointer bg-slate-50/70 transition-colors">
              <FileUp className="w-7 h-7 text-[#2563EB] mb-2" />
              <span className="text-sm font-semibold text-[#0F294A]">
                {pdfFile ? pdfFile.name : 'Klik untuk memilih file PDF soal'}
              </span>
              <span className="text-xs text-slate-500 mt-1">
                Diekstrak langsung di browser menggunakan PDF.js tanpa biaya API AI
              </span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => void handlePdfSelect(e)}
                className="hidden"
              />
            </label>
          </div>

          {extracting && (
            <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-900">
              Sedang membaca dan mengekstrak teks soal dari PDF...
            </div>
          )}

          {scannedError && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div className="text-sm text-red-800 space-y-1">
                <p className="font-semibold">PDF Belum Dapat Diekstrak</p>
                <p className="text-xs leading-relaxed">{scannedError}</p>
              </div>
            </div>
          )}

          {parseNotes.length > 0 && !scannedError && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg space-y-1">
              {parseNotes.map((note, idx) => (
                <p key={idx} className="text-xs text-amber-900">
                  {note}
                </p>
              ))}
            </div>
          )}

          {rawText && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setShowRawText((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline"
              >
                <Eye className="w-3.5 h-3.5" />
                {showRawText ? 'Sembunyikan Teks Mentah PDF' : 'Lihat Teks Mentah Hasil Ekstraksi PDF'}
              </button>
              {showRawText && (
                <textarea
                  readOnly
                  value={rawText}
                  rows={8}
                  className="w-full p-3 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
                />
              )}
            </div>
          )}

          {extractedImages.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">
                Gambar Terdeteksi dari PDF ({extractedImages.length}) — klik gambar lalu tempelkan ke soal yang sesuai jika diperlukan:
              </p>
              <div className="flex flex-wrap gap-3">
                {extractedImages.map((img, i) => (
                  <div
                    key={i}
                    className="border border-slate-200 rounded-lg p-1.5 bg-slate-50 text-center space-y-1"
                  >
                    <img
                      src={img.dataUrl}
                      alt={`Gambar halaman ${img.pageNumber}`}
                      className="h-20 w-auto object-contain rounded"
                      referrerPolicy="no-referrer"
                    />
                    <span className="block text-[11px] text-slate-500">Hal. {img.pageNumber}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Question Editor */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#0F294A]">
                Editor Pemeriksaan Soal ({draftQuestions.length} Soal)
              </h2>
              {draftQuestions.length > 0 && (
                <p className="text-xs text-slate-500">
                  {incompleteCount > 0
                    ? `${incompleteCount} soal masih memerlukan pemeriksaan atau pemilihan kunci jawaban.`
                    : 'Semua soal lengkap dan siap disimpan ke Bank Soal.'}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={startManualBlankDraft}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F294A] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg self-start"
            >
              <Plus className="w-4 h-4" />
              Tambah Soal Manual
            </button>
          </div>

          {importError && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {importError}
            </div>
          )}

          {draftQuestions.map((q) => (
            <div
              key={q.tempId}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-3">
                  <span className="text-sm font-bold text-[#0F294A] tabular-nums">
                    Soal No. {q.order}
                  </span>
                  {q.warnings.length > 0 ? (
                    <span className="text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                      {q.warnings[0]}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Lengkap
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removeDraftQuestion(q.tempId)}
                  className="text-xs text-red-600 hover:text-red-700 inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-600">
                  Teks Pertanyaan
                </label>
                <textarea
                  rows={3}
                  value={q.questionText}
                  onChange={(e) => updateDraftField(q.tempId, 'questionText', e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              {/* Image attachment */}
              <div className="flex flex-wrap items-center gap-3">
                {q.imageUrl ? (
                  <div className="flex items-center gap-3 p-2 border border-slate-200 rounded-lg bg-slate-50">
                    <img
                      src={q.imageUrl}
                      alt={`Ilustrasi soal ${q.order}`}
                      className="h-20 w-auto object-contain rounded"
                      referrerPolicy="no-referrer"
                    />
                    <button
                      type="button"
                      onClick={() => updateDraftField(q.tempId, 'imageUrl', '')}
                      className="p-1 text-red-600 hover:bg-red-50 rounded"
                      title="Hapus gambar"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5" />
                    Unggah Gambar Manual
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const imgFile = e.target.files?.[0];
                        if (imgFile) void handleDraftImageUpload(q.tempId, imgFile);
                      }}
                      className="hidden"
                    />
                  </label>
                )}

                {extractedImages.length > 0 && !q.imageUrl && (
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) {
                        updateDraftField(q.tempId, 'imageUrl', e.target.value);
                      }
                    }}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-700"
                  >
                    <option value="">Atau pilih gambar hasil ekstrak PDF...</option>
                    {extractedImages.map((img, idx) => (
                      <option key={idx} value={img.dataUrl}>
                        Gambar #{idx + 1} (Halaman {img.pageNumber})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Options A-D */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {(['A', 'B', 'C', 'D'] as const).map((opt) => {
                  const fieldKey = `option${opt}` as keyof DraftQuestion;
                  return (
                    <div key={opt} className="flex items-start gap-2">
                      <span className="mt-2 w-7 h-7 rounded-md bg-slate-100 border border-slate-200 text-xs font-bold text-[#0F294A] flex items-center justify-center shrink-0">
                        {opt}
                      </span>
                      <input
                        type="text"
                        value={String(q[fieldKey] || '')}
                        onChange={(e) => updateDraftField(q.tempId, fieldKey, e.target.value)}
                        placeholder={`Teks pilihan ${opt}`}
                        className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  );
                })}
              </div>

              {/* Manual Answer Key */}
              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-3">
                <span className="text-xs font-semibold text-slate-700">
                  Kunci Jawaban Benar:
                </span>
                <div className="flex items-center gap-2">
                  {(['A', 'B', 'C', 'D'] as AnswerOption[]).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => updateDraftField(q.tempId, 'correctAnswer', opt)}
                      className={`w-9 h-9 rounded-lg text-xs font-bold border transition-colors ${
                        q.correctAnswer === opt
                          ? 'bg-[#2563EB] text-white border-[#2563EB]'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ))}

          {draftQuestions.length > 0 && (
            <div className="flex justify-end pt-2">
              <button
                type="button"
                disabled={savingBank}
                onClick={() => void handleSaveBank()}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#0F294A] hover:bg-blue-900 disabled:opacity-60 rounded-lg transition-colors"
              >
                <Save className="w-4 h-4" />
                {savingBank ? 'Menyimpan Bank Soal...' : 'Simpan ke Bank Soal'}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (mode === 'edit' && activeBank) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#0F294A] tracking-tight">
              {activeBank.title}
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              {activeBank.subjectName} · {bankItems.length} soal pilihan ganda
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleAddBlankItemToBank()}
              disabled={editSavingId === 'new'}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F294A] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
            >
              <Plus className="w-4 h-4" />
              Tambah Soal
            </button>
            <button
              type="button"
              onClick={() => setMode('list')}
              className="px-4 py-2 text-sm font-medium text-white bg-[#0F294A] hover:bg-blue-900 rounded-lg"
            >
              Selesai
            </button>
          </div>
        </div>

        {editMessage && (
          <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-900">
            {editMessage}
          </div>
        )}

        {loadingItems ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
            Memuat daftar soal...
          </div>
        ) : (
          <div className="space-y-4">
            {bankItems.map((item) => (
              <div
                key={item.id}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <span className="text-sm font-bold text-[#0F294A] tabular-nums">
                    Soal No. {item.order}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleUpdateItem(item)}
                      disabled={editSavingId === item.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 rounded-md"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {editSavingId === item.id ? 'Menyimpan...' : 'Simpan Soal'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteItem(item)}
                      disabled={editSavingId === item.id}
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded-md"
                      aria-label={`Hapus soal ${item.order}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <textarea
                  rows={2}
                  value={item.questionText}
                  onChange={(e) =>
                    setBankItems((prev) =>
                      prev.map((x) =>
                        x.id === item.id ? { ...x, questionText: e.target.value } : x
                      )
                    )
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />

                {item.imageUrl && (
                  <div className="flex items-center gap-3">
                    <img
                      src={item.imageUrl}
                      alt={`Gambar soal ${item.order}`}
                      className="h-24 w-auto object-contain rounded border border-slate-200"
                      referrerPolicy="no-referrer"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setBankItems((prev) =>
                          prev.map((x) => (x.id === item.id ? { ...x, imageUrl: '' } : x))
                        )
                      }
                      className="text-xs text-red-600 hover:underline"
                    >
                      Hapus gambar
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(['A', 'B', 'C', 'D'] as const).map((opt) => {
                    const key = `option${opt}` as keyof BankQuestionItem;
                    return (
                      <div key={opt} className="flex items-center gap-2">
                        <span className="w-7 h-7 rounded bg-slate-100 border border-slate-200 text-xs font-bold text-[#0F294A] flex items-center justify-center shrink-0">
                          {opt}
                        </span>
                        <input
                          type="text"
                          value={String(item[key] || '')}
                          onChange={(e) =>
                            setBankItems((prev) =>
                              prev.map((x) =>
                                x.id === item.id ? { ...x, [key]: e.target.value } : x
                              )
                            )
                          }
                          className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                        />
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <span className="text-xs font-semibold text-slate-600">Kunci Jawaban:</span>
                  {(['A', 'B', 'C', 'D'] as AnswerOption[]).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() =>
                        setBankItems((prev) =>
                          prev.map((x) =>
                            x.id === item.id ? { ...x, correctAnswer: opt } : x
                          )
                        )
                      }
                      className={`w-8 h-8 rounded-md text-xs font-bold border ${
                        item.correctAnswer === opt
                          ? 'bg-[#2563EB] text-white border-[#2563EB]'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F294A] tracking-tight">Bank Soal</h1>
          <p className="text-sm text-slate-500 mt-1">
            Unggah soal PDF untuk dikonversi, periksa kunci jawabannya, dan gunakan pada jadwal ujian.
          </p>
        </div>
        <button
          type="button"
          onClick={startImportFlow}
          disabled={subjects.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F294A] hover:bg-blue-900 disabled:opacity-50 rounded-lg transition-colors self-start whitespace-nowrap"
        >
          <FileUp className="w-4 h-4" />
          Upload Soal PDF
        </button>
      </div>

      {subjects.length === 0 && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
          Tambahkan minimal satu Mata Pelajaran terlebih dahulu di menu <strong>Mata Pelajaran</strong> sebelum mengunggah Bank Soal.
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex items-center gap-3">
          <label htmlFor="filter-subject" className="text-xs font-semibold text-slate-600">
            Filter Mata Pelajaran:
          </label>
          <select
            id="filter-subject"
            value={filterSubjectId}
            onChange={(e) => setFilterSubjectId(e.target.value)}
            className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-800"
          >
            <option value="all">Semua Mata Pelajaran</option>
            {subjects.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.name}
              </option>
            ))}
          </select>
        </div>
        <span className="text-xs text-slate-500 tabular-nums">
          {filteredBanks.length} bank soal
        </span>
      </div>

      {/* Banks Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredBanks.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <FileText className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-600">Belum ada bank soal.</p>
            <p className="text-xs text-slate-400">
              Klik tombol &ldquo;Upload Soal PDF&rdquo; untuk mulai mengekstrak soal pilihan ganda.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-5">Judul Bank Soal</th>
                  <th className="py-3 px-5">Mata Pelajaran</th>
                  <th className="py-3 px-5 text-right w-32">Jumlah Soal</th>
                  <th className="py-3 px-5 text-right w-64">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredBanks.map((bank) => (
                  <tr key={bank.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-5">
                      <p className="font-semibold text-slate-900">{bank.title}</p>
                      {bank.pdfFileName && (
                        <p className="text-xs text-slate-400 mt-0.5 truncate max-w-xs">
                          PDF: {bank.pdfFileName}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-5 text-slate-700">{bank.subjectName}</td>
                    <td className="py-3.5 px-5 text-right font-semibold text-[#0F294A] tabular-nums">
                      {bank.questionCount}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void openBankEditor(bank)}
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md"
                        >
                          Edit Soal
                        </button>
                        <button
                          type="button"
                          onClick={() => onCreateExamFromBank(bank)}
                          className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-md whitespace-nowrap"
                        >
                          Buat Ujian
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteBank(bank)}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-md"
                          aria-label={`Hapus ${bank.title}`}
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
