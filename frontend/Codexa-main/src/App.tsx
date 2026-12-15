/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { Menu, ArrowLeftRight, ChevronRight } from 'lucide-react';
import {
  PortalRole,
  StudentPage,
  AdminPage,
  Student,
  InterviewResult,
  Assessment,
  Batch,
  ToastMessage,
  ExamPaper,
  ExamSubmission,
  AssignedPdfDocument,
  KnowledgeActivity,
  AuditLogEntry,
} from './types';
import { buildStudentCompass } from './utils/compassEngine';
import {
  initialStudents,
  initialAssessments,
  initialBatches,
  initialHistory,
  initialExamPapers,
  initialExamSubmissions,
} from './data/mockData';
import { getStoredPdfs } from './services/firebaseService';
import { adminHeaders } from './services/geminiService';
import { invalidateCachePrefix } from './utils/apiCache';
import { api, clearAuthToken, hasAuthToken, setAuthExpiredHandler } from './services/api';

// Common Components
import { Toast } from './components/common/Toast';
import { CodexaLogo } from './components/common/CodexaLogo';

// Auth & Portal Selection Screens
import { PortalSelect } from './components/auth/PortalSelect';
import { StudentLogin } from './components/auth/StudentLogin';
import { AdminLogin } from './components/auth/AdminLogin';

// Student Portal Screens
import { StudentSidebar } from './components/student/StudentSidebar';
import { StudentOverview } from './components/student/StudentOverview';
import { StudentCompass } from './components/student/StudentCompass';
import { KnowledgeHub } from './components/student/KnowledgeHub';
import { PracticeInterview } from './components/student/PracticeInterview';
import { InterviewResults } from './components/student/InterviewResults';
import { StudentPerformance } from './components/student/StudentPerformance';
import { StudentSettings } from './components/student/StudentSettings';
import { StudentExams } from './components/student/StudentExams';
import { LiveExamSession } from './components/student/LiveExamSession';

// Admin Portal Screens
import { AdminSidebar } from './components/admin/AdminSidebar';
import { AdminOverview } from './components/admin/AdminOverview';
import { AdminCompass } from './components/admin/AdminCompass';
import { PdfManagement } from './components/admin/PdfManagement';
import { StudentManagement } from './components/admin/StudentManagement';
import { StudentDetail } from './components/admin/StudentDetail';
import { BatchesManagement } from './components/admin/BatchesManagement';
import { AssessmentsList } from './components/admin/AssessmentsList';
import { ReportsView } from './components/admin/ReportsView';
import { AdminSettings } from './components/admin/AdminSettings';
import { PaperManagement } from './components/admin/PaperManagement';
import { ExamSubmissionsReview } from './components/admin/ExamSubmissionsReview';

const STUDENT_PAGE_LABELS: Record<StudentPage, string> = {
  overview: 'Overview',
  compass: 'Codexa Compass',
  knowledge: 'Knowledge Hub',
  exams: 'Assigned Exams',
  'take-exam': 'Live Exam',
  practice: 'Interview Prep',
  results: 'Interview Results',
  history: 'Interview History',
  performance: 'Leaderboard',
  settings: 'Settings',
};

const ADMIN_PAGE_LABELS: Record<AdminPage, string> = {
  overview: 'Overview',
  compass: 'Cohort Compass',
  'pdf-materials': 'PDF Interview Hub',
  papers: 'Coding Papers',
  'review-submission': 'Submissions Review',
  students: 'Students',
  'student-detail': 'Student Profile',
  batches: 'Batches',
  assessments: 'Assessments & Pre-Viva',
  previva: 'Pre-Viva Queue',
  reports: 'Reports',
  settings: 'Settings',
};

export default function App() {
  // Global Navigation & Role State
  const [currentRole, setCurrentRole] = useState<PortalRole>('portal-select');
  const [studentPage, setStudentPage] = useState<StudentPage>('overview');
  const [adminPage, setAdminPage] = useState<AdminPage>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Application Data Stores (Local React State)
  const [students, setStudents] = useState<Student[]>(initialStudents);
  const [assessments, setAssessments] = useState<Assessment[]>(initialAssessments);
  const [batches, setBatches] = useState<Batch[]>(initialBatches);
  const [history, setHistory] = useState<InterviewResult[]>(initialHistory);
  const [pdfDocuments, setPdfDocuments] = useState<AssignedPdfDocument[]>(getStoredPdfs);
  const [knowledgeActivities, setKnowledgeActivities] = useState<KnowledgeActivity[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  const appendAuditLog = (action: string, target: string, details: string) => {
    const entry: AuditLogEntry = {
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      actorRole: 'admin',
      actorName: 'Dr. Marcus Vance',
      action,
      target,
      details,
    };
    setAuditLogs((prev) => [entry, ...prev].slice(0, 50));
    if (!hasAuthToken()) {
      fetch('/api/admin/audit-logs', {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify({ action, target, details }),
      }).catch(() => {});
    }
  };

  // Examination Stores
  const [papers, setPapers] = useState<ExamPaper[]>(initialExamPapers);
  const [examSubmissions, setExamSubmissions] = useState<ExamSubmission[]>(initialExamSubmissions);
  const [activeExamPaper, setActiveExamPaper] = useState<ExamPaper>(initialExamPapers[0]);
  const [selectedReviewPaper, setSelectedReviewPaper] = useState<ExamPaper>(initialExamPapers[0]);

  // Selected Entities
  const [activeStudent, setActiveStudent] = useState<Student>(initialStudents[0]);
  const [activeResult, setActiveResult] = useState<InterviewResult>(initialHistory[0]);
  const [selectedAdminStudent, setSelectedAdminStudent] = useState<Student>(initialStudents[0]);

  const studentCompass = useMemo(
    () =>
      buildStudentCompass({
        student: activeStudent,
        history,
        assessments,
        submissions: examSubmissions,
        knowledgeActivities,
        pdfDocuments,
      }),
    [activeStudent, history, assessments, examSubmissions, knowledgeActivities, pdfDocuments]
  );

  // Toasts & Sync State
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [leaderboardRows, setLeaderboardRows] = useState<any[]>([]);
  const [isSyncingPortal, setIsSyncingPortal] = useState(false);

  const showToast = (title: string, message?: string, type: 'success' | 'info' | 'warning' = 'success') => {
    const id = `toast-${Date.now()}-${Math.random()}`;
    const newToast: ToastMessage = { id, title, message, type };
    setToasts((prev) => [...prev, newToast]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  };

  useEffect(() => {
    setAuthExpiredHandler(() => {
      setCurrentRole('portal-select');
      showToast('Session Expired', 'Please sign in again to continue.', 'warning');
    });
    return () => setAuthExpiredHandler(null);
  }, []);

  const hydrateFromBackend = async (role: 'student' | 'admin') => {
    if (!hasAuthToken()) return;
    setIsSyncingPortal(true);
    try {
      if (role === 'student') {
        const [dash, exams, sessions, board] = await Promise.all([
          api.getStudentDashboard(),
          api.getStudentExams().catch(() => null),
          api.listInterviewSessions().catch(() => null),
          api.getLeaderboard().catch(() => null),
        ]);
        if (dash?.assignedPdfs?.length) setPdfDocuments(dash.assignedPdfs);
        if (dash?.recentAssessments?.length) setAssessments(dash.recentAssessments);
        if (exams?.papers?.length) setPapers(exams.papers);
        if (exams?.submissions?.length) setExamSubmissions(exams.submissions);
        if (Array.isArray(board) && board.length) setLeaderboardRows(board);
        if (Array.isArray(sessions) && sessions.length) {
          setHistory(
            sessions.map((s: any) => ({
              id: s.id,
              studentId: s.studentId,
              projectId: s.pdfDocumentId || '',
              projectTitle: s.pdfTitle,
              date: s.startedAt || 'Recent',
              mode: 'standard',
              overallScore: s.overallScore ?? 0,
              codeUnderstandingScore: s.technicalScore ?? 0,
              speakingDeliveryScore: s.deliveryScore ?? 0,
              questionsAnswered: Array.isArray(s.questions) ? s.questions.length : 0,
              totalQuestions: Array.isArray(s.questions) ? s.questions.length : 5,
              strengths: s.coachingReport?.strengths || [],
              areasToImprove: s.coachingReport?.gaps || [],
              recommendedPracticeTopics: s.coachingReport?.nextSteps || [],
              answers: [],
              deliveryMetrics: {
                hasSpeechData: Boolean(s.coachingReport?.speechMetrics?.hasSpeechData),
                structure: 'Structured',
                pace: 'Measured',
                pauses: 'Natural',
                fillerWords: 'Low',
              },
            }))
          );
        }
      } else {
        const [stRes, btRes, asRes, pdRes, paRes, suRes, logsRes] = await Promise.all([
          api.getAdminStudents({ pageSize: 100 }).catch(() => null),
          api.getAdminBatches().catch(() => null),
          api.getAdminAssessments().catch(() => null),
          api.listPdfs().catch(() => null),
          api.getAdminPapers().catch(() => null),
          api.getAdminSubmissions().catch(() => null),
          api.getAuditLogs().catch(() => null),
        ]);
        if (stRes?.items?.length) setStudents(stRes.items);
        if (Array.isArray(btRes) && btRes.length) setBatches(btRes);
        if (Array.isArray(asRes) && asRes.length) setAssessments(asRes);
        if (Array.isArray(pdRes) && pdRes.length) setPdfDocuments(pdRes);
        if (Array.isArray(paRes) && paRes.length) setPapers(paRes);
        if (Array.isArray(suRes) && suRes.length) setExamSubmissions(suRes);
        if (Array.isArray(logsRes) && logsRes.length) setAuditLogs(logsRes);
      }
    } catch {
      showToast('Offline Mode Active', 'Using cached workspace data while backend reconnects.', 'info');
    } finally {
      setIsSyncingPortal(false);
    }
  };

  const handleDismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const switchPortalRole = (role: PortalRole, toast?: { title: string; message?: string; type?: 'success' | 'info' | 'warning' }) => {
    setToasts([]);
    if (role === 'portal-select') {
      clearAuthToken();
    }
    setCurrentRole(role);
    if (toast) {
      showToast(toast.title, toast.message, toast.type || 'info');
    }
  };

  // Student Actions
  const handleCompleteInterview = (result: InterviewResult) => {
    setHistory((prev) => [result, ...prev]);
    setActiveResult(result);

    const updatedStudentFields = {
      completedSessions: activeStudent.completedSessions + 1,
      codeUnderstandingScore: result.codeUnderstandingScore,
      speakingDeliveryScore: result.speakingDeliveryScore,
      lastActivity: 'Just now',
    };

    setActiveStudent((prev) => ({ ...prev, ...updatedStudentFields }));
    setStudents((prev) =>
      prev.map((s) => (s.id === activeStudent.id ? { ...s, ...updatedStudentFields } : s))
    );

    const newAsm: Assessment = {
      id: `asm-${Date.now()}`,
      studentId: activeStudent.id,
      studentName: activeStudent.name,
      rollNumber: activeStudent.rollNumber,
      department: activeStudent.department,
      batch: activeStudent.batch,
      projectTitle: result.projectTitle,
      type: `${result.mode.replace('-', ' ').toUpperCase()} Viva`,
      completionDate: 'Today',
      score: result.overallScore,
      codeUnderstanding: result.codeUnderstandingScore,
      speakingDelivery: result.speakingDeliveryScore,
      reviewStatus: 'Pending Review',
      questionSummary: result.answers.map((a) => a.questionText).join(' | '),
      studentResponseSnippet: result.answers[0]?.studentAnswer || 'Demonstrated code mechanisms',
      aiEvaluationSummary: `Candidate achieved ${result.codeUnderstandingScore}% on technical comprehension and ${result.speakingDeliveryScore}% on speaking delivery.`,
    };
    setAssessments((prev) => [newAsm, ...prev]);
    showToast('Interview Session Recorded', `Scored ${result.overallScore}/100. Detailed breakdown generated.`);
  };

  const handleUpdateStudent = (updated: Partial<Student>) => {
    setActiveStudent((prev) => ({ ...prev, ...updated }));
    setStudents((prev) =>
      prev.map((s) => (s.id === activeStudent.id ? { ...s, ...updated } : s))
    );
    if (hasAuthToken()) {
      api
        .updateMe({
          name: updated.name,
          department: updated.department,
          batch: updated.batch,
        })
        .catch(() => {});
    }
  };

  // Admin Actions
  const handleUpdateAssessment = (updated: Assessment) => {
    setAssessments((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    if (hasAuthToken()) {
      api
        .reviewAssessment(updated.id, {
          reviewStatus: updated.reviewStatus,
          facultyNotes: updated.facultyNotes,
        })
        .catch(() => {});
    }
    appendAuditLog('ASSESSMENT_REVIEWED', updated.studentName, `Status set to ${updated.reviewStatus} (${updated.score}/100)`);
  };

  const handleSaveFacultyNotes = (studentId: string, notes: string) => {
    setAssessments((prev) =>
      prev.map((a) => (a.studentId === studentId ? { ...a, facultyNotes: notes } : a))
    );
    appendAuditLog('FACULTY_NOTES_UPDATED', studentId, 'Updated student assessment notes.');
  };

  // Exam Paper Handlers
  const handleSavePaper = (paper: ExamPaper) => {
    setPapers((prev) => {
      const exists = prev.some((p) => p.id === paper.id);
      return exists ? prev.map((p) => (p.id === paper.id ? paper : p)) : [paper, ...prev];
    });
    if (hasAuthToken()) {
      api.saveAdminPaper(paper).catch(() => {});
    }
    appendAuditLog('PAPER_SAVED', paper.name, `Saved paper with status ${paper.status}.`);
    showToast('Question Paper Saved', `${paper.name} has been ${paper.status}.`);
  };

  const handleDeletePaper = (paperId: string) => {
    setPapers((prev) => prev.filter((p) => p.id !== paperId));
    if (hasAuthToken()) {
      api.deleteAdminPaper(paperId).catch(() => {});
    }
    appendAuditLog('PAPER_ARCHIVED', paperId, 'Removed question paper.');
    showToast('Paper Removed', 'Question paper archived.');
  };

  const handleToggleReleaseResults = (paperId: string) => {
    setPapers((prev) =>
      prev.map((p) => (p.id === paperId ? { ...p, resultsReleased: !p.resultsReleased } : p))
    );
    if (hasAuthToken()) {
      api.togglePaperRelease(paperId).catch(() => {});
    }
    appendAuditLog('RESULTS_VISIBILITY_TOGGLED', paperId, 'Toggled official paper results visibility.');
    showToast('Official Results Updated', 'Examination score visibility updated for batch students.');
  };

  // PDF Document Handlers
  const handleSavePdfDocument = (doc: AssignedPdfDocument) => {
    setPdfDocuments((prev) => {
      const exists = prev.some((p) => p.id === doc.id);
      return exists ? prev.map((p) => (p.id === doc.id ? doc : p)) : [doc, ...prev];
    });
    invalidateCachePrefix('assigned-pdfs:');
    invalidateCachePrefix('knowledge:');
    setAuditLogs((prev) => [
      {
        id: `audit-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actorRole: 'admin',
        actorName: 'Dr. Marcus Vance',
        action: 'PDF_PUBLISHED',
        target: doc.title,
        details: `Assigned to ${(doc.assignedBatches || []).join(', ')}`,
      },
      ...prev,
    ]);
    showToast('Interview PDF Assigned', `${doc.title} published for batch.`);
  };

  const handleDeletePdfDocument = async (docId: string) => {
    setPdfDocuments((prev) => prev.filter((p) => p.id !== docId));
    invalidateCachePrefix('assigned-pdfs:');
    invalidateCachePrefix('knowledge:');
    if (hasAuthToken()) {
      api.deletePdf(docId).catch(() => {});
    } else {
      try {
        await fetch(`/api/admin/pdfs/${docId}`, {
          method: 'DELETE',
          headers: adminHeaders(),
        });
      } catch (e) {
        console.warn('Backend delete warning:', e);
      }
    }
    setAuditLogs((prev) => [
      {
        id: `audit-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actorRole: 'admin',
        actorName: 'Dr. Marcus Vance',
        action: 'PDF_ARCHIVED',
        target: docId,
        details: 'Removed syllabus PDF from hub.',
      },
      ...prev,
    ]);
    showToast('Document Archived', 'Assigned PDF removed from student viva hub.');
  };

  const handleStartExam = (paper: ExamPaper) => {
    setActiveExamPaper(paper);
    setStudentPage('take-exam');
  };

  const handleSubmitExam = (submission: ExamSubmission) => {
    setExamSubmissions((prev) => [submission, ...prev]);
    if (hasAuthToken()) {
      api
        .submitExam({
          paperId: submission.paperId,
          timeSpentSeconds: submission.timeSpentSeconds,
          proctorAlerts: submission.proctorAlerts,
          answers: submission.answers,
        })
        .catch(() => {});
    }
    setStudentPage('exams');
    showToast(
      'Examination Submitted',
      `Auto-score recorded: ${submission.autoScore}/${submission.totalMarks}. Proctor transcript generated.`
    );
  };

  const handleUpdateExamSubmission = (submission: ExamSubmission) => {
    setExamSubmissions((prev) =>
      prev.map((s) => (s.id === submission.id ? submission : s))
    );
    if (hasAuthToken()) {
      api
        .evaluateSubmission(submission.id, {
          finalScore: submission.finalScore,
          facultyNotes: submission.facultyNotes,
        })
        .catch(() => {});
    }
    appendAuditLog(
      'EXAM_SUBMISSION_EVALUATED',
      submission.studentName,
      `Recorded ${submission.finalScore}/${submission.totalMarks} marks.`
    );
    showToast('Candidate Evaluated', `Final marks recorded for ${submission.studentName}.`);
  };

  const handleOpenSubmissionsReview = (paper: ExamPaper) => {
    setSelectedReviewPaper(paper);
    setAdminPage('review-submission');
  };

  // Render Authentication & Portal Selector Screens
  if (currentRole === 'portal-select') {
    return (
      <>
        <PortalSelect
          onSelectStudent={() => setCurrentRole('student-login')}
          onSelectAdmin={() => setCurrentRole('admin-login')}
        />
        <Toast toasts={toasts} onDismiss={handleDismissToast} />
      </>
    );
  }

  if (currentRole === 'student-login') {
    return (
      <>
        <StudentLogin
          onLogin={(identifier, authenticatedUser) => {
            const matched =
              identifier &&
              students.find(
                (s) =>
                  s.email.toLowerCase() === identifier.toLowerCase() ||
                  s.rollNumber.toLowerCase() === identifier.toLowerCase()
              );
            const signedStudent = authenticatedUser
              ? {
                  id: authenticatedUser.id,
                  name: authenticatedUser.name,
                  rollNumber: authenticatedUser.rollNumber || 'CS26-000',
                  email: authenticatedUser.email,
                  department: authenticatedUser.department || 'Computer Science',
                  batch: authenticatedUser.batch || '2026 CS-A',
                  completedSessions: authenticatedUser.completedSessions ?? 0,
                  codeUnderstandingScore: authenticatedUser.codeUnderstandingScore ?? 75,
                  speakingDeliveryScore: authenticatedUser.speakingDeliveryScore ?? 75,
                  readinessStatus: (authenticatedUser.readinessStatus === 'Placement Ready'
                    ? 'Ready'
                    : authenticatedUser.readinessStatus === 'Needs Practice'
                      ? 'Needs Practice'
                      : 'Marginal') as Student['readinessStatus'],
                  lastActivity: authenticatedUser.lastActivity || 'Just now',
                }
              : matched || activeStudent;
            setActiveStudent(signedStudent);
            setStudentPage('overview');
            switchPortalRole('student', { title: 'Signed in', message: `Welcome back, ${signedStudent.name}.`, type: 'success' });
            void hydrateFromBackend('student');
          }}
          onBack={() => switchPortalRole('portal-select')}
        />
        <Toast toasts={toasts} onDismiss={handleDismissToast} />
      </>
    );
  }

  if (currentRole === 'admin-login') {
    return (
      <>
        <AdminLogin
          onLogin={() => {
            setAdminPage('overview');
            switchPortalRole('admin', { title: 'Signed in', message: 'Admin console session active.', type: 'success' });
            void hydrateFromBackend('admin');
          }}
          onBack={() => switchPortalRole('portal-select')}
        />
        <Toast toasts={toasts} onDismiss={handleDismissToast} />
      </>
    );
  }

  // Render Student Portal Layout
  if (currentRole === 'student') {
    if (studentPage === 'take-exam') {
      return (
        <LiveExamSession
          paper={activeExamPaper}
          studentName={activeStudent.name}
          studentRoll={activeStudent.rollNumber}
          studentBatch={activeStudent.batch}
          studentId={activeStudent.id}
          onSubmitExam={handleSubmitExam}
          onExit={() => setStudentPage('exams')}
        />
      );
    }

    return (
      <div className="h-screen bg-[#F8FAFC] flex flex-col overflow-hidden">
        <div className="flex flex-1 min-h-0 overflow-hidden">
          <StudentSidebar
            currentPage={studentPage}
            onNavigate={(page) => setStudentPage(page)}
            onLogout={() => {
              switchPortalRole('portal-select', { title: 'Signed Out', message: 'Returned to portal selection.', type: 'info' });
            }}
            mobileOpen={mobileMenuOpen}
            onCloseMobile={() => setMobileMenuOpen(false)}
            studentName={activeStudent.name}
            studentRoll={activeStudent.rollNumber}
          />

          <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
            {/* Compact Workspace Top Bar */}
            <header className="h-11 bg-white border-b border-[#E2E8F0] px-3 sm:px-5 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  onClick={() => setMobileMenuOpen(true)}
                  className="lg:hidden p-1.5 text-[#64748B] hover:text-[#0F172A] rounded cursor-pointer"
                  aria-label="Open navigation menu"
                >
                  <Menu className="w-4 h-4" />
                </button>
                <div className="lg:hidden">
                  <CodexaLogo size="sm" />
                </div>
                <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 text-xs font-medium">
                  <span className="text-[#64748B]">Student</span>
                  <ChevronRight className="w-3.5 h-3.5 text-[#CBD5E1]" />
                  <span className="text-[#0F172A]">
                    {STUDENT_PAGE_LABELS[studentPage]}
                  </span>
                </nav>
              </div>

              <div className="flex items-center gap-2">
                {isSyncingPortal && (
                  <span className="text-[11px] font-medium text-[#64748B]">Syncing…</span>
                )}
                <button
                  onClick={() => {
                    switchPortalRole('portal-select', { title: 'Switched Portal', message: 'Returned to portal selection.', type: 'info' });
                  }}
                  className="inline-flex items-center gap-1.5 h-7 px-2.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] rounded-md border border-[#E2E8F0] transition-colors cursor-pointer"
                  title="Switch between Student and Admin portals"
                >
                  <ArrowLeftRight className="w-3 h-3 text-[#64748B]" />
                  <span className="hidden sm:inline">Switch portal</span>
                </button>
              </div>
            </header>

            <main className="flex-1 overflow-y-auto p-3 sm:p-4 lg:p-5">
              <div className="max-w-6xl mx-auto w-full">
                <div key={studentPage} className="w-full">
                    {studentPage === 'overview' && (
                      <StudentOverview
                        student={activeStudent}
                        documents={pdfDocuments}
                        latestResult={history[0] || activeResult}
                        papers={papers}
                        submissions={examSubmissions}
                        compassSnapshot={studentCompass}
                        onNavigate={(page) => setStudentPage(page)}
                      />
                    )}

                    {studentPage === 'compass' && (
                      <StudentCompass
                        student={activeStudent}
                        snapshot={studentCompass}
                        onNavigate={(page) => setStudentPage(page)}
                      />
                    )}

                    {studentPage === 'knowledge' && (
                      <KnowledgeHub
                        student={activeStudent}
                        documents={pdfDocuments}
                        onRecordActivity={(act) => {
                          setKnowledgeActivities((prev) => [act, ...prev]);
                          if (act.activityType === 'quiz' && typeof act.score === 'number') {
                            showToast(
                              'Knowledge Check Recorded',
                              `Scored ${act.score}% — Codexa Compass updated.`
                            );
                          }
                        }}
                        onNavigate={(page) => setStudentPage(page)}
                      />
                    )}

                    {studentPage === 'exams' && (
                      <StudentExams
                        student={activeStudent}
                        papers={papers}
                        submissions={examSubmissions}
                        onStartExam={handleStartExam}
                        onNavigate={(page) => setStudentPage(page)}
                      />
                    )}

                    {(studentPage === 'practice' || studentPage === 'history') && (
                      <PracticeInterview
                        activeStudent={activeStudent}
                        documents={pdfDocuments}
                        history={history}
                        initialTab={studentPage === 'history' ? 'history' : 'practice'}
                        onViewResult={(res) => setActiveResult(res)}
                        onCompleteInterview={handleCompleteInterview}
                        onNavigate={(page) => setStudentPage(page)}
                      />
                    )}

                    {studentPage === 'results' && (
                      <InterviewResults
                        result={activeResult}
                        onNavigate={(page) => setStudentPage(page)}
                        onPracticeAgain={() => setStudentPage('practice')}
                      />
                    )}

                    {studentPage === 'performance' && (
                      <StudentPerformance
                        student={activeStudent}
                        leaderboardRows={leaderboardRows}
                        onNavigate={(page) => setStudentPage(page)}
                      />
                    )}

                    {studentPage === 'settings' && (
                      <StudentSettings
                        student={activeStudent}
                        onUpdateStudent={handleUpdateStudent}
                        onLogout={() => switchPortalRole('portal-select')}
                        showToast={showToast}
                      />
                    )}
                </div>
              </div>
            </main>
          </div>
        </div>

        <Toast toasts={toasts} onDismiss={handleDismissToast} />
      </div>
    );
  }

  // Render Admin Portal Layout
  return (
    <div className="h-screen bg-[#F8FAFC] flex flex-col overflow-hidden">
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <AdminSidebar
          currentPage={adminPage}
          onNavigate={(page) => setAdminPage(page)}
          onLogout={() => {
            switchPortalRole('portal-select', { title: 'Signed Out', message: 'Returned to portal selection.', type: 'info' });
          }}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <header className="h-11 bg-white border-b border-[#E2E8F0] px-3 sm:px-5 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-1.5 text-[#64748B] hover:text-[#0F172A] rounded cursor-pointer"
                aria-label="Open navigation menu"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="lg:hidden">
                <CodexaLogo size="sm" />
              </div>
              <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 text-xs font-medium">
                <span className="text-[#64748B]">Admin</span>
                <ChevronRight className="w-3.5 h-3.5 text-[#CBD5E1]" />
                <span className="text-[#0F172A]">
                  {ADMIN_PAGE_LABELS[adminPage]}
                </span>
              </nav>
            </div>

            <button
              onClick={() => {
                switchPortalRole('portal-select', { title: 'Switched Portal', message: 'Returned to portal selection.', type: 'info' });
              }}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] rounded-md border border-[#E2E8F0] transition-colors cursor-pointer"
              title="Switch between Student and Admin portals"
            >
              <ArrowLeftRight className="w-3 h-3 text-[#64748B]" />
              <span className="hidden sm:inline">Switch portal</span>
            </button>
          </header>

          <main className="flex-1 overflow-y-auto p-3 sm:p-4 lg:p-5">
            <div className="max-w-6xl mx-auto w-full">
              <div key={adminPage} className="w-full">
                  {adminPage === 'overview' && (
                    <AdminOverview
                      students={students}
                      assessments={assessments}
                      batches={batches}
                      onSelectStudent={(std) => {
                        setSelectedAdminStudent(std);
                        setAdminPage('student-detail');
                      }}
                      onNavigate={(page) => setAdminPage(page)}
                    />
                  )}

                  {adminPage === 'compass' && (
                    <AdminCompass
                      students={students}
                      assessments={assessments}
                      batches={batches}
                      submissions={examSubmissions}
                      onSelectStudent={(std) => {
                        setSelectedAdminStudent(std);
                        setAdminPage('student-detail');
                      }}
                      onNavigate={(page) => setAdminPage(page)}
                    />
                  )}

                  {adminPage === 'pdf-materials' && (
                    <PdfManagement
                      documents={pdfDocuments}
                      batches={batches}
                      students={students}
                      onSaveDocument={handleSavePdfDocument}
                      onDeleteDocument={handleDeletePdfDocument}
                      showToast={showToast}
                    />
                  )}

                  {adminPage === 'papers' && (
                    <PaperManagement
                      papers={papers}
                      submissions={examSubmissions}
                      batches={batches}
                      students={students}
                      onSavePaper={handleSavePaper}
                      onDeletePaper={handleDeletePaper}
                      onOpenSubmissions={handleOpenSubmissionsReview}
                      onToggleReleaseResults={handleToggleReleaseResults}
                      onNavigate={(page) => setAdminPage(page)}
                    />
                  )}

                  {adminPage === 'review-submission' && (
                    <ExamSubmissionsReview
                      paper={selectedReviewPaper}
                      submissions={examSubmissions.filter((s) => s.paperId === selectedReviewPaper.id)}
                      onBack={() => setAdminPage('papers')}
                      onUpdateSubmission={handleUpdateExamSubmission}
                      onToggleReleaseResults={handleToggleReleaseResults}
                    />
                  )}

                  {adminPage === 'students' && (
                    <StudentManagement
                      students={students}
                      batches={batches}
                      onSelectStudent={(std) => {
                        setSelectedAdminStudent(std);
                        setAdminPage('student-detail');
                      }}
                      onNavigate={(page) => setAdminPage(page)}
                    />
                  )}

                  {adminPage === 'student-detail' && (
                    <StudentDetail
                      student={selectedAdminStudent}
                      documents={pdfDocuments}
                      assessments={assessments}
                      onBack={() => setAdminPage('students')}
                      onSaveFacultyNotes={handleSaveFacultyNotes}
                      showToast={showToast}
                    />
                  )}

                  {adminPage === 'batches' && <BatchesManagement batches={batches} />}

                  {(adminPage === 'assessments' || adminPage === 'previva') && (
                    <AssessmentsList
                      assessments={assessments}
                      onUpdateAssessment={handleUpdateAssessment}
                      showToast={showToast}
                      defaultStatusFilter={adminPage === 'previva' ? 'Pending Review' : 'all'}
                    />
                  )}

                  {adminPage === 'reports' && (
                    <ReportsView
                      students={students}
                      assessments={assessments}
                      batches={batches}
                      submissions={examSubmissions}
                      showToast={showToast}
                    />
                  )}

                  {adminPage === 'settings' && (
                    <AdminSettings
                      auditLogs={auditLogs}
                      onLogout={() => setCurrentRole('portal-select')}
                      showToast={showToast}
                    />
                  )}
              </div>
            </div>
          </main>
        </div>
      </div>

      <Toast toasts={toasts} onDismiss={handleDismissToast} />
    </div>
  );
}
