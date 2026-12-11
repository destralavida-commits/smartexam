import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, db, handleFirestoreError, OperationType, storage } from '../lib/firebase';
import {
  type AnswerOption,
  type BankQuestionItem,
  type DraftQuestion,
  type Exam,
  type ExamAnswer,
  type ExamAnswerKey,
  type ExamQuestion,
  type ExamResult,
  type ExamSession,
  type ExamStatus,
  FIELD_LIMITS,
  type QuestionBank,
  type SchoolClass,
  type SchoolSetting,
  type Subject,
} from '../types/models';

export function generateSafeId(prefix: string): string {
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${raw}`.slice(0, 64);
}

function clampString(value: string, max: number): string {
  return value.trim().slice(0, max);
}

// --- School Settings ---
export async function getSchoolSettings(): Promise<SchoolSetting> {
  const path = 'settings/school';
  try {
    const snap = await getDoc(doc(db, 'settings', 'school'));
    if (snap.exists()) {
      const data = snap.data();
      return {
        schoolName: data.schoolName || 'SD Negeri Harapan Bangsa',
        academicYear: data.academicYear || '2026/2027',
        principalName: data.principalName || '',
        updatedAt: data.updatedAt,
      };
    }
    return {
      schoolName: 'SD Negeri Harapan Bangsa',
      academicYear: '2026/2027',
      principalName: '',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveSchoolSettings(input: {
  schoolName: string;
  academicYear: string;
  principalName?: string;
}): Promise<void> {
  const path = 'settings/school';
  try {
    await setDoc(doc(db, 'settings', 'school'), {
      schoolName: clampString(input.schoolName, FIELD_LIMITS.schoolNameMax) || 'Sekolah Dasar',
      academicYear: clampString(input.academicYear, FIELD_LIMITS.academicYearMax) || '2026/2027',
      principalName: clampString(input.principalName || '', FIELD_LIMITS.principalNameMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listAdminUsers(): Promise<
  Array<{ uid: string; email: string; displayName: string; role: string }>
> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid || d.id),
        email: String(data.email || ''),
        displayName: String(data.displayName || ''),
        role: String(data.role || 'admin'),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function registerAdminUser(input: {
  uid: string;
  email: string;
  displayName: string;
}): Promise<void> {
  const uid = clampString(input.uid, FIELD_LIMITS.idMax);
  const path = `users/${uid}`;
  try {
    await setDoc(doc(db, 'users', uid), {
      uid,
      email: clampString(input.email, 160),
      displayName: clampString(input.displayName, 120),
      role: 'admin',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeAdminUser(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listAccessRequests(): Promise<
  Array<{
    uid: string;
    email: string;
    displayName: string;
    status: 'pending' | 'approved' | 'rejected';
    reviewedBy?: string;
    createdAt?: unknown;
    updatedAt?: unknown;
  }>
> {
  const path = 'accessRequests';
  try {
    const snap = await getDocs(
      query(collection(db, path), orderBy('updatedAt', 'desc'), limit(100))
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid || d.id),
        email: String(data.email || ''),
        displayName: String(data.displayName || ''),
        status: (data.status || 'pending') as 'pending' | 'approved' | 'rejected',
        reviewedBy: data.reviewedBy ? String(data.reviewedBy) : undefined,
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function approveAccessRequest(
  requestItem: { uid: string; email: string; displayName: string },
  reviewerUid: string
): Promise<void> {
  const path = `accessRequests/${requestItem.uid}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', requestItem.uid), {
      uid: requestItem.uid,
      email: clampString(requestItem.email, 160),
      displayName: clampString(requestItem.displayName, 120),
      role: 'admin',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'accessRequests', requestItem.uid), {
      status: 'approved',
      reviewedBy: reviewerUid,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function rejectAccessRequest(uid: string, reviewerUid: string): Promise<void> {
  const path = `accessRequests/${uid}`;
  try {
    await updateDoc(doc(db, 'accessRequests', uid), {
      status: 'rejected',
      reviewedBy: reviewerUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAccessRequest(uid: string): Promise<void> {
  const path = `accessRequests/${uid}`;
  try {
    await deleteDoc(doc(db, 'accessRequests', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Classes ---
export async function listClasses(onlyActive = false): Promise<SchoolClass[]> {
  const path = 'classes';
  try {
    const q = onlyActive
      ? query(collection(db, path), where('isActive', '==', true), limit(100))
      : query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as SchoolClass)
      .sort((a, b) => a.name.localeCompare(b.name, 'id'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createClass(name: string): Promise<SchoolClass> {
  const id = generateSafeId('cls');
  const path = `classes/${id}`;
  const cleanName = clampString(name, FIELD_LIMITS.classNameMax);
  try {
    await setDoc(doc(db, 'classes', id), {
      id,
      name: cleanName,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, name: cleanName, isActive: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateClass(
  id: string,
  updates: { name?: string; isActive?: boolean }
): Promise<void> {
  const path = `classes/${id}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.name !== undefined) {
      payload.name = clampString(updates.name, FIELD_LIMITS.classNameMax);
    }
    if (updates.isActive !== undefined) {
      payload.isActive = updates.isActive;
    }
    await updateDoc(doc(db, 'classes', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteClass(id: string): Promise<void> {
  const path = `classes/${id}`;
  try {
    await deleteDoc(doc(db, 'classes', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Subjects ---
export async function listSubjects(): Promise<Subject[]> {
  const path = 'subjects';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs
      .map((d) => d.data() as Subject)
      .sort((a, b) => a.name.localeCompare(b.name, 'id'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createSubject(name: string, code: string): Promise<Subject> {
  const id = generateSafeId('sub');
  const path = `subjects/${id}`;
  const cleanName = clampString(name, FIELD_LIMITS.subjectNameMax);
  const cleanCode = clampString(code.toUpperCase(), FIELD_LIMITS.subjectCodeMax);
  try {
    await setDoc(doc(db, 'subjects', id), {
      id,
      name: cleanName,
      code: cleanCode,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, name: cleanName, code: cleanCode };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSubject(id: string, name: string, code: string): Promise<void> {
  const path = `subjects/${id}`;
  try {
    await updateDoc(doc(db, 'subjects', id), {
      name: clampString(name, FIELD_LIMITS.subjectNameMax),
      code: clampString(code.toUpperCase(), FIELD_LIMITS.subjectCodeMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSubject(id: string): Promise<void> {
  const path = `subjects/${id}`;
  try {
    await deleteDoc(doc(db, 'subjects', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Storage Uploads ---
export async function uploadPdfFile(
  file: File,
  subjectId: string
): Promise<{ url: string; fileName: string; storageUploaded: boolean }> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
  try {
    const storageRef = ref(storage, `pdfs/${subjectId}/${Date.now()}_${safeName}`);
    await uploadBytes(storageRef, file, { contentType: 'application/pdf' });
    const url = await getDownloadURL(storageRef);
    return { url, fileName: file.name.slice(0, 255), storageUploaded: true };
  } catch (err) {
    console.warn('Firebase Storage PDF upload skipped/unavailable:', err);
    return { url: '', fileName: file.name.slice(0, 255), storageUploaded: false };
  }
}

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 900;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        resolve(dataUrl.slice(0, FIELD_LIMITS.imageDataMax));
      };
      img.onerror = () => reject(new Error('Gagal memproses gambar.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

export async function uploadQuestionImage(
  file: File,
  bankId: string,
  questionId: string
): Promise<string> {
  try {
    const storageRef = ref(storage, `question-images/${bankId}/${questionId}_${Date.now()}.png`);
    await uploadBytes(storageRef, file);
    return await getDownloadURL(storageRef);
  } catch {
    return compressImageToDataUrl(file);
  }
}

// --- Question Banks ---
export async function listQuestionBanks(): Promise<QuestionBank[]> {
  const path = 'questionBanks';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => d.data() as QuestionBank);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listBankQuestions(bankId: string): Promise<BankQuestionItem[]> {
  const path = `questionBanks/${bankId}/questions`;
  try {
    const snap = await getDocs(
      query(collection(db, 'questionBanks', bankId, 'questions'), orderBy('order', 'asc'), limit(500))
    );
    return snap.docs.map((d) => d.data() as BankQuestionItem);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveNewQuestionBank(input: {
  title: string;
  subjectId: string;
  subjectName: string;
  pdfFileName?: string;
  pdfUrl?: string;
  questions: DraftQuestion[];
}): Promise<QuestionBank> {
  const bankId = generateSafeId('bank');
  const path = `questionBanks/${bankId}`;
  const cleanTitle = clampString(input.title, FIELD_LIMITS.bankTitleMax);

  try {
    await setDoc(doc(db, 'questionBanks', bankId), {
      id: bankId,
      title: cleanTitle,
      subjectId: input.subjectId,
      subjectName: clampString(input.subjectName, FIELD_LIMITS.subjectNameMax),
      pdfFileName: clampString(input.pdfFileName || '', 255),
      pdfUrl: clampString(input.pdfUrl || '', 2048),
      questionCount: input.questions.length,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Save items in batches of 400
    for (let i = 0; i < input.questions.length; i += 400) {
      const batch = writeBatch(db);
      const slice = input.questions.slice(i, i + 400);
      for (const q of slice) {
        const qId = generateSafeId('q');
        const qRef = doc(db, 'questionBanks', bankId, 'questions', qId);
        const payload: Record<string, unknown> = {
          id: qId,
          bankId,
          order: q.order,
          questionText: clampString(q.questionText, FIELD_LIMITS.questionTextMax),
          optionA: clampString(q.optionA, FIELD_LIMITS.optionTextMax),
          optionB: clampString(q.optionB, FIELD_LIMITS.optionTextMax),
          optionC: clampString(q.optionC, FIELD_LIMITS.optionTextMax),
          optionD: clampString(q.optionD, FIELD_LIMITS.optionTextMax),
          correctAnswer: (q.correctAnswer || 'A') as AnswerOption,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (q.imageUrl && q.imageUrl.length > 0 && q.imageUrl.length <= FIELD_LIMITS.imageDataMax) {
          payload.imageUrl = q.imageUrl;
        }
        batch.set(qRef, payload);
      }
      await batch.commit();
    }

    return {
      id: bankId,
      title: cleanTitle,
      subjectId: input.subjectId,
      subjectName: input.subjectName,
      pdfFileName: input.pdfFileName,
      pdfUrl: input.pdfUrl,
      questionCount: input.questions.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateBankQuestion(
  bankId: string,
  question: BankQuestionItem
): Promise<void> {
  const path = `questionBanks/${bankId}/questions/${question.id}`;
  try {
    const payload: Record<string, unknown> = {
      order: question.order,
      questionText: clampString(question.questionText, FIELD_LIMITS.questionTextMax),
      optionA: clampString(question.optionA, FIELD_LIMITS.optionTextMax),
      optionB: clampString(question.optionB, FIELD_LIMITS.optionTextMax),
      optionC: clampString(question.optionC, FIELD_LIMITS.optionTextMax),
      optionD: clampString(question.optionD, FIELD_LIMITS.optionTextMax),
      correctAnswer: question.correctAnswer,
      updatedAt: serverTimestamp(),
    };
    if (question.imageUrl !== undefined) {
      payload.imageUrl = question.imageUrl.slice(0, FIELD_LIMITS.imageDataMax);
    }
    await updateDoc(doc(db, 'questionBanks', bankId, 'questions', question.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addBankQuestion(
  bankId: string,
  input: Omit<BankQuestionItem, 'id' | 'bankId' | 'createdAt' | 'updatedAt'>,
  newCount: number
): Promise<void> {
  const qId = generateSafeId('q');
  const path = `questionBanks/${bankId}/questions/${qId}`;
  try {
    const batch = writeBatch(db);
    const payload: Record<string, unknown> = {
      id: qId,
      bankId,
      order: input.order,
      questionText: clampString(input.questionText, FIELD_LIMITS.questionTextMax),
      optionA: clampString(input.optionA, FIELD_LIMITS.optionTextMax),
      optionB: clampString(input.optionB, FIELD_LIMITS.optionTextMax),
      optionC: clampString(input.optionC, FIELD_LIMITS.optionTextMax),
      optionD: clampString(input.optionD, FIELD_LIMITS.optionTextMax),
      correctAnswer: input.correctAnswer,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.imageUrl) {
      payload.imageUrl = input.imageUrl.slice(0, FIELD_LIMITS.imageDataMax);
    }
    batch.set(doc(db, 'questionBanks', bankId, 'questions', qId), payload);
    batch.update(doc(db, 'questionBanks', bankId), {
      questionCount: newCount,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteBankQuestion(
  bankId: string,
  questionId: string,
  remainingCount: number
): Promise<void> {
  const path = `questionBanks/${bankId}/questions/${questionId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'questionBanks', bankId, 'questions', questionId));
    batch.update(doc(db, 'questionBanks', bankId), {
      questionCount: Math.max(0, remainingCount),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteQuestionBank(bankId: string): Promise<void> {
  const path = `questionBanks/${bankId}`;
  try {
    const items = await listBankQuestions(bankId);
    for (let i = 0; i < items.length; i += 400) {
      const batch = writeBatch(db);
      for (const item of items.slice(i, i + 400)) {
        batch.delete(doc(db, 'questionBanks', bankId, 'questions', item.id));
      }
      await batch.commit();
    }
    await deleteDoc(doc(db, 'questionBanks', bankId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Server Grading Key Sync ---
export async function syncExamKeysToServer(
  examId: string,
  kkm: number,
  totalQuestions: number,
  keys: Record<string, AnswerOption>
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Admin belum login untuk menyinkronkan kunci jawaban.');
  }
  const token = await currentUser.getIdToken();
  const res = await fetch(`/api/exams/${encodeURIComponent(examId)}/keys`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ kkm, totalQuestions, keys }),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || 'Gagal menyinkronkan kunci jawaban ke server penilai.');
  }
}

// --- Exams ---
export async function listExams(onlyActive = false): Promise<Exam[]> {
  const path = 'exams';
  try {
    const q = onlyActive
      ? query(collection(db, path), where('status', '==', 'active'), limit(100))
      : query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Exam);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createOrUpdateExam(input: {
  existingExamId?: string;
  title: string;
  subjectId: string;
  subjectName: string;
  bankId: string;
  bankTitle: string;
  classIds: string[];
  classNames: string[];
  kkm: number;
  durationMinutes: number;
  startTime: string;
  endTime: string;
  status: ExamStatus;
}): Promise<Exam> {
  const examId = input.existingExamId || generateSafeId('exam');
  const path = `exams/${examId}`;
  const bankQuestions = await listBankQuestions(input.bankId);
  if (bankQuestions.length === 0) {
    throw new Error('Bank soal yang dipilih belum memiliki soal.');
  }

  try {
    if (input.existingExamId) {
      // Remove existing examQuestions before rewriting from selected bank
      const oldQuestionsSnap = await getDocs(
        query(collection(db, 'examQuestions'), where('examId', '==', examId), limit(500))
      );
      for (let i = 0; i < oldQuestionsSnap.docs.length; i += 400) {
        const delBatch = writeBatch(db);
        for (const d of oldQuestionsSnap.docs.slice(i, i + 400)) {
          delBatch.delete(d.ref);
        }
        await delBatch.commit();
      }
      await updateDoc(doc(db, 'exams', examId), {
        title: clampString(input.title, FIELD_LIMITS.examTitleMax),
        subjectId: input.subjectId,
        subjectName: clampString(input.subjectName, FIELD_LIMITS.subjectNameMax),
        bankId: input.bankId,
        bankTitle: clampString(input.bankTitle, FIELD_LIMITS.bankTitleMax),
        classIds: input.classIds.slice(0, 30),
        classNames: input.classNames.slice(0, 30),
        kkm: input.kkm,
        durationMinutes: input.durationMinutes,
        startTime: input.startTime,
        endTime: input.endTime,
        status: input.status,
        questionCount: bankQuestions.length,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'exams', examId), {
        id: examId,
        title: clampString(input.title, FIELD_LIMITS.examTitleMax),
        subjectId: input.subjectId,
        subjectName: clampString(input.subjectName, FIELD_LIMITS.subjectNameMax),
        bankId: input.bankId,
        bankTitle: clampString(input.bankTitle, FIELD_LIMITS.bankTitleMax),
        classIds: input.classIds.slice(0, 30),
        classNames: input.classNames.slice(0, 30),
        kkm: input.kkm,
        durationMinutes: input.durationMinutes,
        startTime: input.startTime,
        endTime: input.endTime,
        status: input.status,
        questionCount: bankQuestions.length,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const answerKeysMap: Record<string, AnswerOption> = {};

    // Write public examQuestions WITHOUT correctAnswer
    for (let i = 0; i < bankQuestions.length; i += 400) {
      const batch = writeBatch(db);
      for (const bq of bankQuestions.slice(i, i + 400)) {
        const eqId = generateSafeId('eq');
        answerKeysMap[eqId] = bq.correctAnswer;
        const payload: Record<string, unknown> = {
          id: eqId,
          examId,
          order: bq.order,
          questionText: clampString(bq.questionText, FIELD_LIMITS.questionTextMax),
          optionA: clampString(bq.optionA, FIELD_LIMITS.optionTextMax),
          optionB: clampString(bq.optionB, FIELD_LIMITS.optionTextMax),
          optionC: clampString(bq.optionC, FIELD_LIMITS.optionTextMax),
          optionD: clampString(bq.optionD, FIELD_LIMITS.optionTextMax),
          createdAt: serverTimestamp(),
        };
        if (bq.imageUrl && bq.imageUrl.length > 0) {
          payload.imageUrl = bq.imageUrl.slice(0, FIELD_LIMITS.imageDataMax);
        }
        batch.set(doc(db, 'examQuestions', eqId), payload);
      }
      await batch.commit();
    }

    // Store private answer keys in examAnswerKeys (Admin-only)
    await setDoc(doc(db, 'examAnswerKeys', examId), {
      id: examId,
      examId,
      kkm: input.kkm,
      totalQuestions: bankQuestions.length,
      keys: answerKeysMap,
      updatedAt: serverTimestamp(),
    });

    // Sync keys to server grading vault
    await syncExamKeysToServer(examId, input.kkm, bankQuestions.length, answerKeysMap);

    return {
      id: examId,
      title: input.title,
      subjectId: input.subjectId,
      subjectName: input.subjectName,
      bankId: input.bankId,
      bankTitle: input.bankTitle,
      classIds: input.classIds,
      classNames: input.classNames,
      kkm: input.kkm,
      durationMinutes: input.durationMinutes,
      startTime: input.startTime,
      endTime: input.endTime,
      status: input.status,
      questionCount: bankQuestions.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateExamStatus(examId: string, status: ExamStatus): Promise<void> {
  const path = `exams/${examId}`;
  try {
    await updateDoc(doc(db, 'exams', examId), {
      status,
      updatedAt: serverTimestamp(),
    });
    if (status === 'active') {
      const keySnap = await getDoc(doc(db, 'examAnswerKeys', examId));
      if (keySnap.exists()) {
        const keyData = keySnap.data() as ExamAnswerKey;
        await syncExamKeysToServer(examId, keyData.kkm, keyData.totalQuestions, keyData.keys);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncAllActiveExamKeys(): Promise<void> {
  try {
    const activeExams = await listExams(true);
    for (const exam of activeExams) {
      const keySnap = await getDoc(doc(db, 'examAnswerKeys', exam.id));
      if (keySnap.exists()) {
        const kd = keySnap.data() as ExamAnswerKey;
        await syncExamKeysToServer(exam.id, kd.kkm, kd.totalQuestions, kd.keys);
      }
    }
  } catch (err) {
    console.warn('Background key sync warning:', err);
  }
}

export async function deleteExam(examId: string): Promise<void> {
  const path = `exams/${examId}`;
  try {
    const eqSnap = await getDocs(
      query(collection(db, 'examQuestions'), where('examId', '==', examId), limit(500))
    );
    for (let i = 0; i < eqSnap.docs.length; i += 400) {
      const batch = writeBatch(db);
      for (const d of eqSnap.docs.slice(i, i + 400)) {
        batch.delete(d.ref);
      }
      await batch.commit();
    }
    await deleteDoc(doc(db, 'examAnswerKeys', examId)).catch(() => {});
    await deleteDoc(doc(db, 'exams', examId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Student Exam Flow ---
export async function listPublicExamQuestions(examId: string): Promise<ExamQuestion[]> {
  const path = 'examQuestions';
  try {
    const snap = await getDocs(
      query(collection(db, 'examQuestions'), where('examId', '==', examId), limit(500))
    );
    return snap.docs
      .map((d) => d.data() as ExamQuestion)
      .sort((a, b) => a.order - b.order);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createStudentExamSession(input: {
  exam: Exam;
  studentName: string;
  classId: string;
  className: string;
}): Promise<ExamSession> {
  const sessionId = generateSafeId('sess');
  const path = `examSessions/${sessionId}`;
  const cleanName = clampString(input.studentName, FIELD_LIMITS.studentNameMax);
  try {
    await setDoc(doc(db, 'examSessions', sessionId), {
      id: sessionId,
      examId: input.exam.id,
      examTitle: clampString(input.exam.title, FIELD_LIMITS.examTitleMax),
      subjectId: input.exam.subjectId,
      subjectName: clampString(input.exam.subjectName, FIELD_LIMITS.subjectNameMax),
      studentName: cleanName,
      classId: input.classId,
      className: clampString(input.className, FIELD_LIMITS.classNameMax),
      status: 'in_progress',
      answeredCount: 0,
      startedAt: serverTimestamp(),
    });
    return {
      id: sessionId,
      examId: input.exam.id,
      examTitle: input.exam.title,
      subjectId: input.exam.subjectId,
      subjectName: input.exam.subjectName,
      studentName: cleanName,
      classId: input.classId,
      className: input.className,
      status: 'in_progress',
      answeredCount: 0,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function getExamSession(sessionId: string): Promise<ExamSession | null> {
  const path = `examSessions/${sessionId}`;
  try {
    const snap = await getDoc(doc(db, 'examSessions', sessionId));
    return snap.exists() ? (snap.data() as ExamSession) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function getExistingSessionAnswers(
  sessionId: string,
  questionIds: string[]
): Promise<Record<string, AnswerOption>> {
  const result: Record<string, AnswerOption> = {};
  await Promise.all(
    questionIds.map(async (qId) => {
      const answerId = `${sessionId}_${qId}`;
      try {
        const snap = await getDoc(doc(db, 'examAnswers', answerId));
        if (snap.exists()) {
          const data = snap.data() as ExamAnswer;
          result[qId] = data.selectedOption;
        }
      } catch {
        // Ignore single missing doc
      }
    })
  );
  return result;
}

export async function saveStudentAnswer(input: {
  sessionId: string;
  examId: string;
  questionId: string;
  selectedOption: AnswerOption;
  answeredCount: number;
}): Promise<void> {
  const answerId = `${input.sessionId}_${input.questionId}`;
  const path = `examAnswers/${answerId}`;
  try {
    await setDoc(doc(db, 'examAnswers', answerId), {
      id: answerId,
      sessionId: input.sessionId,
      examId: input.examId,
      questionId: input.questionId,
      selectedOption: input.selectedOption,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'examSessions', input.sessionId), {
      answeredCount: input.answeredCount,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function submitAndGradeStudentExam(input: {
  session: ExamSession;
  answers: Record<string, AnswerOption>;
  durationSeconds: number;
}): Promise<ExamResult> {
  // Grade securely on the server without exposing answer keys to student browser
  const gradeResponse = await fetch('/api/student/submit-exam', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sessionId: input.session.id,
      examId: input.session.examId,
      answers: input.answers,
    }),
  });

  const graded = await gradeResponse.json();
  if (!gradeResponse.ok) {
    throw new Error(graded.error || 'Gagal menilai ujian di server.');
  }

  // Ensure any unsaved offline answers are flushed while session is still in_progress
  if (!graded.serverPersisted) {
    for (const [qId, opt] of Object.entries(input.answers)) {
      const answerId = `${input.session.id}_${qId}`;
      try {
        await setDoc(doc(db, 'examAnswers', answerId), {
          id: answerId,
          sessionId: input.session.id,
          examId: input.session.examId,
          questionId: qId,
          selectedOption: opt,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Continue final submission even if individual answer was already saved
      }
    }

    const resultPath = `examResults/${input.session.id}`;
    try {
      const batch = writeBatch(db);
      const sessionRef = doc(db, 'examSessions', input.session.id);
      const resultRef = doc(db, 'examResults', input.session.id);

      batch.update(sessionRef, {
        status: 'submitted',
        answeredCount: Object.keys(input.answers).length,
        submittedAt: serverTimestamp(),
      });

      const finalResult: Record<string, unknown> = {
        id: input.session.id,
        sessionId: input.session.id,
        examId: input.session.examId,
        examTitle: clampString(input.session.examTitle, FIELD_LIMITS.examTitleMax),
        subjectId: input.session.subjectId,
        subjectName: clampString(input.session.subjectName, FIELD_LIMITS.subjectNameMax),
        studentName: clampString(input.session.studentName, FIELD_LIMITS.studentNameMax),
        classId: input.session.classId,
        className: clampString(input.session.className, FIELD_LIMITS.classNameMax),
        totalQuestions: graded.totalQuestions,
        correctCount: graded.correctCount,
        wrongCount: graded.wrongCount,
        score: graded.score,
        kkm: graded.kkm,
        passed: graded.passed,
        durationSeconds: Math.max(0, Math.round(input.durationSeconds)),
        submittedAt: serverTimestamp(),
      };

      batch.set(resultRef, finalResult);
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, resultPath);
    }
  }

  return {
    id: input.session.id,
    sessionId: input.session.id,
    examId: input.session.examId,
    examTitle: input.session.examTitle,
    subjectId: input.session.subjectId,
    subjectName: input.session.subjectName,
    studentName: input.session.studentName,
    classId: input.session.classId,
    className: input.session.className,
    totalQuestions: graded.totalQuestions,
    correctCount: graded.correctCount,
    wrongCount: graded.wrongCount,
    score: graded.score,
    kkm: graded.kkm,
    passed: graded.passed,
    durationSeconds: Math.max(0, Math.round(input.durationSeconds)),
  };
}

export async function getExamResultBySession(sessionId: string): Promise<ExamResult | null> {
  const path = `examResults/${sessionId}`;
  try {
    const snap = await getDoc(doc(db, 'examResults', sessionId));
    return snap.exists() ? (snap.data() as ExamResult) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

// --- Admin Exam Results & Sessions ---
export async function listExamResults(): Promise<ExamResult[]> {
  const path = 'examResults';
  try {
    const snap = await getDocs(
      query(collection(db, path), orderBy('submittedAt', 'desc'), limit(300))
    );
    return snap.docs.map((d) => d.data() as ExamResult);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listExamSessions(): Promise<ExamSession[]> {
  const path = 'examSessions';
  try {
    const snap = await getDocs(
      query(collection(db, path), orderBy('startedAt', 'desc'), limit(200))
    );
    return snap.docs.map((d) => d.data() as ExamSession);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteExamResult(resultId: string): Promise<void> {
  const path = `examResults/${resultId}`;
  try {
    await deleteDoc(doc(db, 'examResults', resultId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
