export type AnswerOption = 'A' | 'B' | 'C' | 'D';
export type ExamStatus = 'draft' | 'active' | 'finished';
export type SessionStatus = 'in_progress' | 'submitted';

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export const FIELD_LIMITS = {
  idMax: 128,
  classNameMax: 64,
  subjectNameMax: 100,
  subjectCodeMax: 24,
  bankTitleMax: 160,
  questionTextMax: 4000,
  optionTextMax: 1000,
  examTitleMax: 160,
  studentNameMax: 120,
  schoolNameMax: 160,
  academicYearMax: 32,
  principalNameMax: 120,
  imageDataMax: 500000,
} as const;

export interface SchoolSetting {
  schoolName: string;
  academicYear: string;
  principalName?: string;
  updatedAt?: unknown;
}

export interface SchoolClass {
  id: string;
  name: string;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Subject {
  id: string;
  name: string;
  code: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface QuestionBank {
  id: string;
  title: string;
  subjectId: string;
  subjectName: string;
  pdfFileName?: string;
  pdfUrl?: string;
  questionCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BankQuestionItem {
  id: string;
  bankId: string;
  order: number;
  questionText: string;
  imageUrl?: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctAnswer: AnswerOption;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DraftQuestion {
  tempId: string;
  order: number;
  questionText: string;
  imageUrl?: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctAnswer: AnswerOption | '';
  warnings: string[];
}

export interface Exam {
  id: string;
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
  questionCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExamQuestion {
  id: string;
  examId: string;
  order: number;
  questionText: string;
  imageUrl?: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  createdAt?: unknown;
}

export interface ExamAnswerKey {
  id: string;
  examId: string;
  kkm: number;
  totalQuestions: number;
  keys: Record<string, AnswerOption>;
  updatedAt?: unknown;
}

export interface ExamSession {
  id: string;
  examId: string;
  examTitle: string;
  subjectId: string;
  subjectName: string;
  studentName: string;
  classId: string;
  className: string;
  status: SessionStatus;
  answeredCount: number;
  startedAt?: unknown;
  submittedAt?: unknown;
}

export interface ExamAnswer {
  id: string;
  sessionId: string;
  examId: string;
  questionId: string;
  selectedOption: AnswerOption;
  updatedAt?: unknown;
}

export interface ExamResult {
  id: string;
  sessionId: string;
  examId: string;
  examTitle: string;
  subjectId: string;
  subjectName: string;
  studentName: string;
  classId: string;
  className: string;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  score: number;
  kkm: number;
  passed: boolean;
  durationSeconds: number;
  submittedAt?: unknown;
}

export type AccessRequestStatus = 'none' | 'pending' | 'approved' | 'rejected';

export interface AccessRequest {
  uid: string;
  email: string;
  displayName: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}
