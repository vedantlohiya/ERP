export type PortalRole = 'portal-select' | 'student-login' | 'admin-login' | 'student' | 'admin';

export type StudentPage =
  | 'overview'
  | 'compass'
  | 'knowledge'
  | 'exams'
  | 'take-exam'
  | 'practice'
  | 'results'
  | 'history'
  | 'performance'
  | 'settings';

export type AdminPage =
  | 'overview'
  | 'compass'
  | 'pdf-materials'
  | 'students'
  | 'student-detail'
  | 'batches'
  | 'assessments'
  | 'papers'
  | 'review-submission'
  | 'previva'
  | 'reports'
  | 'settings';

export type ReadinessStatus = 'Ready' | 'Needs Practice' | 'Marginal';

export interface Student {
  id: string;
  name: string;
  rollNumber: string;
  email: string;
  department: string;
  batch: string;
  completedSessions: number;
  codeUnderstandingScore: number;
  speakingDeliveryScore: number;
  readinessStatus: ReadinessStatus;
  lastActivity: string;
}

export type InterviewMode = 'standard' | 'trap-hint' | 'break-it';
export type InterviewTrack = 'technical' | 'hr' | 'subject';

export interface InterviewQuestion {
  id: string;
  projectId: string;
  mode: InterviewMode;
  questionNumber: number;
  questionText: string;
  category: string;
  contextSnippet?: string;
  trapHint?: string;
  isTrapCorrect?: boolean;
  bugSnippet?: string;
  sampleAnswer: string;
  evaluationCriteria: string;
}

export interface SubmittedAnswer {
  questionId: string;
  questionText: string;
  mode: InterviewMode;
  studentAnswer: string;
  feedback: string;
  codeUnderstandingScore: number;
  speakingDeliveryScore: number;
  trapHandledCorrectly?: boolean;
}

export interface InterviewResult {
  id: string;
  studentId: string;
  projectId: string;
  projectTitle: string;
  date: string;
  mode: InterviewMode;
  overallScore: number;
  codeUnderstandingScore: number;
  speakingDeliveryScore: number;
  questionsAnswered: number;
  totalQuestions: number;
  strengths: string[];
  areasToImprove: string[];
  recommendedPracticeTopics: string[];
  answers: SubmittedAnswer[];
  deliveryMetrics: {
    hasSpeechData?: boolean;
    structure: string;
    pace: string;
    pauses: string;
    fillerWords: string;
  };
}

export interface Assessment {
  id: string;
  studentId: string;
  studentName: string;
  rollNumber: string;
  department: string;
  batch: string;
  projectTitle: string;
  type: string;
  completionDate: string;
  score: number;
  codeUnderstanding: number;
  speakingDelivery: number;
  reviewStatus: 'Pending Review' | 'Faculty Reviewed';
  facultyNotes?: string;
  reviewedBy?: string;
  questionSummary: string;
  studentResponseSnippet: string;
  aiEvaluationSummary: string;
}

export interface Batch {
  id: string;
  name: string;
  department: string;
  totalStudents: number;
  completedAssessments: number;
  averageReadiness: number;
  needsPracticeCount: number;
}

export interface ToastMessage {
  id: string;
  title: string;
  message?: string;
  type: 'success' | 'info' | 'warning';
}

export type ExamLanguage = 'cpp' | 'java' | 'python' | 'javascript';

export interface ExamTestCase {
  id: string;
  input: string;
  expectedOutput: string;
  isHidden?: boolean;
  marks: number;
  explanation?: string;
}

export interface ExamQuestion {
  id: string;
  title: string;
  marks: number;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  category?: string;
  contextSnippet?: string;
  sampleAnswer?: string;
  problemStatement: string;
  constraints: string[];
  sampleInputsOutputs: {
    input: string;
    output: string;
    explanation?: string;
  }[];
  testCases: ExamTestCase[];
  supportedLanguages: ExamLanguage[];
  starterCode: Record<ExamLanguage, string>;
}

export type PaperStatus = 'draft' | 'scheduled' | 'published' | 'completed';

export interface ExamPaper {
  id: string;
  name: string;
  subject: string;
  batch: string;
  assignedBatches: string[];
  assignedStudentIds?: string[];
  totalMarks: number;
  durationMinutes: number;
  examDate: string;
  startTime: string;
  endTime: string;
  status: PaperStatus;
  questions: ExamQuestion[];
  createdDate: string;
  createdBy: string;
  pdfSourceFileName?: string;
  resultsReleased: boolean;
  instructions?: string[];
}

export interface ProctorAlert {
  id: string;
  timestamp: string;
  type: 'tab_switch' | 'face_missing' | 'multiple_faces' | 'fullscreen_exit';
  severity: 'low' | 'medium' | 'high';
  message: string;
}

export interface QuestionAnswerSubmission {
  questionId: string;
  language: ExamLanguage;
  code: string;
  testCasesPassed: number;
  totalTestCases: number;
  score: number;
  runtimeMs: number;
  memoryMb: number;
  facultyFeedback?: string;
}

export interface ExamSubmission {
  id: string;
  paperId: string;
  studentId: string;
  studentName: string;
  rollNumber: string;
  batch: string;
  submittedAt: string;
  timeSpentSeconds: number;
  autoScore: number;
  manualMarksOverride?: number;
  finalScore: number;
  totalMarks: number;
  status: 'submitted' | 'evaluating' | 'reviewed';
  proctorAlerts: ProctorAlert[];
  answers: QuestionAnswerSubmission[];
  facultyNotes?: string;
  evaluatedBy?: string;
  evaluationDate?: string;
}

export type TargetAssignmentType = 'batch' | 'class' | 'student';

export interface AssignedPdfDocument {
  id: string;
  title: string;
  subject: string;
  fileName: string;
  fileSize: string;
  pageCount: number;
  uploadedAt: string;
  status: 'Processing' | 'Ready' | 'Failed';
  extractedText: string;
  summary: string;
  keyTopics: string[];
  interviewQuestions?: InterviewQuestionItem[];
  targetType: TargetAssignmentType;
  assignedBatches: string[];
  assignedClass: string;
  assignedStudentIds: string[];
  createdBy: string;
}

export interface InterviewQuestionItem {
  id: string;
  questionNumber: number;
  questionText: string;
  topic: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  contextSnippet?: string;
  studentAnswer?: string;
  answeredAt?: string;
  followUpQuestion?: string;
  studentFollowUpAnswer?: string;
  followUpAnsweredAt?: string;
  score?: number;
  feedback?: string;
  modelAnswer?: string;
}

export interface AnswerCorrection {
  questionNumber: number;
  questionText: string;
  studentResponse: string;
  studentFollowUpResponse?: string;
  critique: string;
  modelAnswer: string;
  groundedSourceTip: string;
  score: number;
}

export interface CoachingReport {
  overallScore: number;
  technicalUnderstandingScore: number;
  speakingDeliveryScore: number;
  documentGroundingScore: number;
  strengths: string[];
  weaknesses: string[];
  answerCorrections: AnswerCorrection[];
  improvementTips: string[];
  recommendedStudyTopics: string[];
  deliveryMetrics: {
    hasSpeechData?: boolean;
    wordsPerMinute?: number;
    spokenWordCount?: number;
    durationSeconds?: number;
    cadence: string;
    fillerWords: string;
    articulationClarity: string;
  };
}

export interface FirebaseInterviewSession {
  id: string;
  pdfDocumentId: string;
  pdfTitle: string;
  pdfSubject: string;
  track?: InterviewTrack;
  studentId: string;
  studentName: string;
  studentRoll: string;
  studentBatch: string;
  startedAt: string;
  completedAt: string;
  status: 'completed' | 'in-progress';
  questions: InterviewQuestionItem[];
  coachingReport: CoachingReport;
  savedToFirebase?: boolean;
}

export interface KnowledgeCitation {
  documentId: string;
  documentTitle: string;
  sectionLabel: string;
  snippet: string;
}

export interface KnowledgePracticeQuestion {
  id: string;
  question: string;
  topic: string;
  sectionLabel: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface KnowledgeActivity {
  id: string;
  studentId: string;
  documentId: string;
  documentTitle: string;
  topic: string;
  activityType: 'qa' | 'summary' | 'quiz';
  score?: number;
  timestamp: string;
}

export type CompetencyDomainId =
  | 'algorithms-coding'
  | 'technical-viva'
  | 'communication-delivery'
  | 'course-theory';

export interface CompassEvidenceItem {
  id: string;
  sourceType: 'coding-exam' | 'interview' | 'project' | 'assessment' | 'knowledge';
  title: string;
  date: string;
  metricLabel: string;
  score: number;
  verifiedBy: 'system' | 'faculty' | 'self-practice';
}

export interface CompassCompetency {
  id: CompetencyDomainId;
  name: string;
  score: number | null;
  status: 'Strong' | 'Developing' | 'Needs Focus' | 'No Evidence';
  evidence: CompassEvidenceItem[];
  deltaFromBaseline?: number;
}

export interface CompassRecommendation {
  id: string;
  title: string;
  rationale: string;
  targetCompetencyId: CompetencyDomainId;
  targetPage: StudentPage;
  actionLabel: string;
  evidenceCitations: string[];
  isAiGenerated: boolean;
}

export interface CompassTimelinePoint {
  id: string;
  date: string;
  label: string;
  score: number;
  sourceType: CompassEvidenceItem['sourceType'];
}

export interface CompassSnapshot {
  studentId: string;
  overallReadinessScore: number | null;
  competencies: CompassCompetency[];
  strengths: string[];
  skillGaps: string[];
  recommendations: CompassRecommendation[];
  timeline: CompassTimelinePoint[];
  completedEvidenceCount: number;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorRole: 'admin' | 'student';
  actorName: string;
  action: string;
  target: string;
  details: string;
}


