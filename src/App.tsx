import React, { useCallback, useEffect, useState } from 'react';
import { AdminLayout, type AdminSection } from './components/AdminLayout';
import { AdminLogin } from './components/AdminLogin';
import { AdminOverview } from './components/AdminOverview';
import { ClassesManager } from './components/ClassesManager';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExamResultsAdmin } from './components/ExamResultsAdmin';
import { ExamsManager } from './components/ExamsManager';
import { QuestionBanksManager } from './components/QuestionBanksManager';
import { SettingsManager } from './components/SettingsManager';
import { StudentPortal } from './components/StudentPortal';
import { SubjectsManager } from './components/SubjectsManager';
import { AuthProvider, useAuth } from './context/AuthContext';
import {
  getSchoolSettings,
  listClasses,
  listExamResults,
  listExams,
  listQuestionBanks,
  listSubjects,
  syncAllActiveExamKeys,
} from './services/firestoreService';
import type {
  Exam,
  ExamResult,
  QuestionBank,
  SchoolClass,
  SchoolSetting,
  Subject,
} from './types/models';

function AdminDashboardApp({ onGoToStudent }: { onGoToStudent: () => void }) {
  const { authReady, user, isAdmin, adminChecked } = useAuth();
  const [section, setSection] = useState<AdminSection>('dashboard');
  const [loadingData, setLoadingData] = useState(false);

  const [schoolSetting, setSchoolSetting] = useState<SchoolSetting>({
    schoolName: 'SD Negeri Harapan Bangsa',
    academicYear: '2026/2027',
    principalName: '',
  });
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [banks, setBanks] = useState<QuestionBank[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [results, setResults] = useState<ExamResult[]>([]);
  const [preselectedBank, setPreselectedBank] = useState<QuestionBank | null>(null);

  const loadAdminData = useCallback(async () => {
    if (!authReady || !user || !isAdmin) return;
    setLoadingData(true);
    try {
      const [setting, cls, subs, bks, exms, res] = await Promise.all([
        getSchoolSettings(),
        listClasses(false),
        listSubjects(),
        listQuestionBanks(),
        listExams(false),
        listExamResults(),
      ]);
      setSchoolSetting(setting);
      setClasses(cls);
      setSubjects(subs);
      setBanks(bks);
      setExams(exms);
      setResults(res);
    } finally {
      setLoadingData(false);
    }
  }, [authReady, user, isAdmin]);

  useEffect(() => {
    if (authReady && user && isAdmin) {
      void loadAdminData();
      void syncAllActiveExamKeys();
    }
  }, [authReady, user, isAdmin, loadAdminData]);

  if (!authReady || (user && !adminChecked)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm font-medium text-slate-500">Memeriksa sesi admin...</div>
      </div>
    );
  }

  if (!user || !isAdmin) {
    return <AdminLogin onGoToStudent={onGoToStudent} />;
  }

  return (
    <AdminLayout
      activeSection={section}
      onSelectSection={setSection}
      onGoToStudent={onGoToStudent}
      schoolName={schoolSetting.schoolName}
    >
      {section === 'dashboard' && (
        <AdminOverview
          classes={classes}
          subjects={subjects}
          exams={exams}
          results={results}
          loading={loadingData}
          onNavigate={setSection}
        />
      )}
      {section === 'classes' && (
        <ClassesManager classes={classes} onRefresh={loadAdminData} />
      )}
      {section === 'subjects' && (
        <SubjectsManager subjects={subjects} onRefresh={loadAdminData} />
      )}
      {section === 'banks' && (
        <QuestionBanksManager
          subjects={subjects}
          banks={banks}
          onRefresh={loadAdminData}
          onCreateExamFromBank={(bank) => {
            setPreselectedBank(bank);
            setSection('exams');
          }}
        />
      )}
      {section === 'exams' && (
        <ExamsManager
          classes={classes}
          subjects={subjects}
          banks={banks}
          exams={exams}
          preselectedBank={preselectedBank}
          onClearPreselectedBank={() => setPreselectedBank(null)}
          onRefresh={loadAdminData}
        />
      )}
      {section === 'results' && (
        <ExamResultsAdmin
          results={results}
          exams={exams}
          classes={classes}
          subjects={subjects}
          schoolName={schoolSetting.schoolName}
          onRefresh={loadAdminData}
        />
      )}
      {section === 'settings' && (
        <SettingsManager schoolSetting={schoolSetting} onRefresh={loadAdminData} />
      )}
    </AdminLayout>
  );
}

function AppRouter() {
  const [route, setRoute] = useState<'student' | 'admin'>(() =>
    window.location.pathname.startsWith('/admin') ? 'admin' : 'student'
  );

  useEffect(() => {
    const onPopState = () => {
      setRoute(window.location.pathname.startsWith('/admin') ? 'admin' : 'student');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (next: 'student' | 'admin') => {
    const targetPath = next === 'admin' ? '/admin' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setRoute(next);
  };

  if (route === 'admin') {
    return <AdminDashboardApp onGoToStudent={() => navigate('student')} />;
  }

  return <StudentPortal onGoToAdmin={() => navigate('admin')} />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppRouter />
      </AuthProvider>
    </ErrorBoundary>
  );
}
