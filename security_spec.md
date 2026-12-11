# Security Specification — UJIAN CERDAS

## 1. Data Invariants
1. **Admin Authority**: Only verified admin accounts (`users/{uid}` with `role == 'admin'` or bootstrapped verified admin email) can create, update, or delete classes, subjects, question banks, exams, exam questions, and answer keys, or list/export all exam results and sessions.
2. **Answer Key Isolation**: Correct answers are stored exclusively in `questionBanks/{bankId}/questions/{questionId}` and `examAnswerKeys/{examId}`. Student-facing `examQuestions` documents never contain `correctAnswer`.
3. **Active Exam & Class Gate**: A student cannot start an `examSession` unless the referenced `exam` exists, has `status == 'active'`, and includes the student's `classId` in `classIds`.
4. **Single Submission & Terminal State Locking**: An `examSession` starts in `status == 'in_progress'`. Once transitioned to `status == 'submitted'`, students cannot update the session or any linked `examAnswers`, nor create a second `examResults/{sessionId}` document.
5. **Atomic Result Creation**: Creating `examResults/{sessionId}` requires an atomic batch update transitioning `examSessions/{sessionId}.status` from `'in_progress'` to `'submitted'` (`getAfter`).
6. **Temporal Integrity**: All `createdAt`, `updatedAt`, `startedAt`, and `submittedAt` fields are verified against `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Class Creation**: Anonymous client attempts `create` on `/classes/c1` -> `PERMISSION_DENIED`.
2. **Shadow Field / Role Escalation**: User attempts `create` on `/users/{uid}` with `role: 'admin'` -> `PERMISSION_DENIED`.
3. **Email Spoofing Attack**: Client with matching admin email but `email_verified: false` attempts write on `/subjects/s1` -> `PERMISSION_DENIED`.
4. **Answer Key Read Leak**: Unauthenticated student attempts `get` or `list` on `/examAnswerKeys/exam1` -> `PERMISSION_DENIED`.
5. **Question Bank Read Leak**: Unauthenticated student attempts `list` on `/questionBanks` -> `PERMISSION_DENIED`.
6. **Draft Exam Access**: Student attempts `get` on `/exams/draftExam` where `status == 'draft'` -> `PERMISSION_DENIED`.
7. **Unauthorized Class Session**: Student in `class_2A` attempts `create` on `/examSessions/sess1` for an exam restricted to `['class_1A']` -> `PERMISSION_DENIED`.
8. **Duplicate Result Submission**: Student attempts second `create` on `/examResults/sess1` or updates `score: 100` after `status == 'submitted'` -> `PERMISSION_DENIED`.
9. **Post-Submit Answer Tampering**: Student attempts `update` on `/examAnswers/sess1_q1` after `examSessions/sess1` is `'submitted'` -> `PERMISSION_DENIED`.
10. **PII List Scraping**: Unauthenticated student attempts `list` on `/examResults` or `/examSessions` -> `PERMISSION_DENIED`.
11. **ID Poisoning**: Client attempts `get` or `create` with a 1500-char ID or invalid characters `../admin` -> `PERMISSION_DENIED`.
12. **Client Timestamp Spoofing**: Client attempts `create` on `/examSessions/sess1` with backdated `startedAt` != `request.time` -> `PERMISSION_DENIED`.
