/**
 * Security Rules Verification Suite (Dirty Dozen Payloads) for UJIAN CERDAS.
 * Run against Firebase Emulator Suite (@firebase/rules-unit-testing) when testing locally.
 */
import { readFileSync } from 'node:fs';

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Unauthenticated Class Creation', collection: 'classes', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Self-Assigned Admin Role Escalation', collection: 'users', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Unverified Admin Email Spoof', collection: 'subjects', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Student Answer Key Read Leak', collection: 'examAnswerKeys', op: 'get', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Student Question Bank List Leak', collection: 'questionBanks', op: 'list', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Draft Exam Read by Student', collection: 'exams', op: 'get', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Session Creation for Non-Allowed Class', collection: 'examSessions', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Duplicate Result / Score Tampering', collection: 'examResults', op: 'update', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Post-Submission Answer Modification', collection: 'examAnswers', op: 'update', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Unauthenticated Exam Results Scraping', collection: 'examResults', op: 'list', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Oversized / Malformed Document ID Poisoning', collection: 'examSessions', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Backdated Client Timestamp Spoofing', collection: 'examSessions', op: 'create', expected: 'PERMISSION_DENIED' },
] as const;

export function loadRulesText(): string {
  return readFileSync('firestore.rules', 'utf8');
}
