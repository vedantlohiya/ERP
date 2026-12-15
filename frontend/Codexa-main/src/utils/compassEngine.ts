import {
  Assessment,
  AssignedPdfDocument,
  CompassCompetency,
  CompassEvidenceItem,
  CompassRecommendation,
  CompassSnapshot,
  CompassTimelinePoint,
  CompetencyDomainId,
  ExamSubmission,
  InterviewResult,
  KnowledgeActivity,
  Student,
} from '../types';

function average(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return Math.round(nums.reduce((sum, n) => sum + n, 0) / nums.length);
}

function classifyStatus(score: number | null): CompassCompetency['status'] {
  if (score === null) return 'No Evidence';
  if (score >= 82) return 'Strong';
  if (score >= 68) return 'Developing';
  return 'Needs Focus';
}

export interface BuildCompassInput {
  student: Student;
  history: InterviewResult[];
  assessments: Assessment[];
  submissions: ExamSubmission[];
  knowledgeActivities: KnowledgeActivity[];
  pdfDocuments: AssignedPdfDocument[];
}

/**
 * Deterministic competency synthesis strictly from real available evidence
 * (Coding Exams, PDF Interviews, Faculty Assessments, Knowledge Hub checks).
 */
export function buildStudentCompass({
  student,
  history,
  assessments,
  submissions,
  knowledgeActivities,
  pdfDocuments,
}: BuildCompassInput): CompassSnapshot {
  const studentHistory = history.filter((h) => h.studentId === student.id);
  const studentAssessments = assessments.filter((a) => a.studentId === student.id);
  const studentSubmissions = submissions.filter((s) => s.studentId === student.id);
  const studentActivities = knowledgeActivities.filter((k) => k.studentId === student.id);

  const algoEvidence: CompassEvidenceItem[] = studentSubmissions.map((sub) => {
    const pct =
      sub.totalMarks > 0
        ? Math.round(((sub.finalScore ?? sub.autoScore) / sub.totalMarks) * 100)
        : 0;
    return {
      id: `ev-exam-${sub.id}`,
      sourceType: 'coding-exam',
      title: 'Coding Paper Submission',
      date: sub.submittedAt,
      metricLabel: `${sub.finalScore ?? sub.autoScore}/${sub.totalMarks} marks (${pct}%)`,
      score: pct,
      verifiedBy: sub.status === 'reviewed' ? 'faculty' : 'system',
    };
  });

  const vivaEvidence: CompassEvidenceItem[] = [
    ...studentHistory.map((h) => ({
      id: `ev-int-${h.id}`,
      sourceType: 'interview' as const,
      title: h.projectTitle,
      date: h.date,
      metricLabel: `Technical ${h.codeUnderstandingScore}% (${h.questionsAnswered}/${h.totalQuestions} Qs)`,
      score: h.codeUnderstandingScore,
      verifiedBy: 'self-practice' as const,
    })),
    ...studentAssessments.map((a) => ({
      id: `ev-asm-viva-${a.id}`,
      sourceType: 'assessment' as const,
      title: `${a.projectTitle} Evaluation`,
      date: a.completionDate,
      metricLabel: `Score ${a.score}/100`,
      score: a.score,
      verifiedBy: a.reviewStatus === 'Faculty Reviewed' ? ('faculty' as const) : ('system' as const),
    })),
  ];

  const deliveryEvidence: CompassEvidenceItem[] = [
    ...studentHistory.map((h) => ({
      id: `ev-del-${h.id}`,
      sourceType: 'interview' as const,
      title: `${h.projectTitle} Delivery`,
      date: h.date,
      metricLabel: `Delivery ${h.speakingDeliveryScore}%`,
      score: h.speakingDeliveryScore,
      verifiedBy: 'self-practice' as const,
    })),
    ...studentAssessments.map((a) => ({
      id: `ev-asm-del-${a.id}`,
      sourceType: 'assessment' as const,
      title: `${a.projectTitle} Articulation`,
      date: a.completionDate,
      metricLabel: `Delivery ${a.speakingDelivery}%`,
      score: a.speakingDelivery,
      verifiedBy: a.reviewStatus === 'Faculty Reviewed' ? ('faculty' as const) : ('system' as const),
    })),
  ];

  const theoryEvidence: CompassEvidenceItem[] = studentActivities
    .filter((act) => typeof act.score === 'number' || act.activityType === 'qa' || act.activityType === 'summary')
    .map((act) => ({
      id: `ev-kh-${act.id}`,
      sourceType: 'knowledge' as const,
      title: `${act.documentTitle} (${act.activityType.toUpperCase()})`,
      date: act.timestamp,
      metricLabel:
        typeof act.score === 'number'
          ? `Quiz score ${act.score}% on ${act.topic}`
          : `Studied: ${act.topic}`,
      score: typeof act.score === 'number' ? act.score : 75,
      verifiedBy: 'self-practice' as const,
    }));

  const rawDomains: { id: CompetencyDomainId; name: string; evidence: CompassEvidenceItem[] }[] = [
    { id: 'algorithms-coding', name: 'Algorithms & Coding Execution', evidence: algoEvidence },
    { id: 'technical-viva', name: 'PDF Interview & Subject Mastery', evidence: vivaEvidence },
    { id: 'communication-delivery', name: 'Communication & Delivery', evidence: deliveryEvidence },
    { id: 'course-theory', name: 'Course Material Mastery', evidence: theoryEvidence },
  ];

  const competencies: CompassCompetency[] = rawDomains.map((d) => {
    const score = average(d.evidence.map((e) => e.score));
    return {
      id: d.id,
      name: d.name,
      score,
      status: classifyStatus(score),
      evidence: d.evidence,
    };
  });

  const scoredDomains = competencies.filter((c) => c.score !== null);
  const overallReadinessScore = average(scoredDomains.map((c) => c.score as number));

  const strengths: string[] = [];
  const skillGaps: string[] = [];

  for (const c of competencies) {
    if (c.score === null) {
      skillGaps.push(`${c.name}: no recorded evidence yet.`);
    } else if (c.score >= 82) {
      strengths.push(`${c.name} (${c.score}% across ${c.evidence.length} evidence items).`);
    } else if (c.score < 78) {
      skillGaps.push(`${c.name} (${c.score}%) below placement target (82%+).`);
    }
  }

  for (const h of studentHistory.slice(0, 2)) {
    if (h.areasToImprove[0] && skillGaps.length < 4) {
      skillGaps.push(h.areasToImprove[0]);
    }
    if (h.strengths[0] && strengths.length < 4) {
      strengths.push(h.strengths[0]);
    }
  }

  const recommendations: CompassRecommendation[] = [];
  const sortedLowest = [...competencies].sort((a, b) => {
    if (a.score === null && b.score !== null) return -1;
    if (b.score === null && a.score !== null) return 1;
    return (a.score ?? 0) - (b.score ?? 0);
  });

  const assignedDocsCount = pdfDocuments.filter(
    (d) =>
      d.assignedStudentIds?.includes(student.id) ||
      d.assignedBatches?.includes(student.batch) ||
      d.assignedBatches?.includes('all')
  ).length;

  for (const domain of sortedLowest.slice(0, 3)) {
    if (domain.id === 'algorithms-coding') {
      recommendations.push({
        id: `rec-${domain.id}`,
        title:
          domain.score === null
            ? 'Complete an Assigned Coding Exam'
            : 'Improve Coding Test-Case Coverage',
        rationale:
          domain.score === null
            ? 'No coding submissions recorded yet.'
            : `Coding exam performance averages ${domain.score}%.`,
        targetCompetencyId: domain.id,
        targetPage: 'exams',
        actionLabel: 'Assigned Exams',
        evidenceCitations: domain.evidence.slice(0, 2).map((e) => `${e.title}: ${e.metricLabel}`),
        isAiGenerated: false,
      });
    } else if (domain.id === 'course-theory') {
      recommendations.push({
        id: `rec-${domain.id}`,
        title:
          domain.score === null
            ? 'Run a Practice Check in Knowledge Hub'
            : 'Reinforce Assigned PDF Concepts',
        rationale:
          domain.score === null
            ? `${assignedDocsCount} assigned PDF(s) available with no study quiz yet.`
            : `Syllabus mastery sits at ${domain.score}%.`,
        targetCompetencyId: domain.id,
        targetPage: 'knowledge',
        actionLabel: 'Knowledge Hub',
        evidenceCitations: domain.evidence.slice(0, 2).map((e) => `${e.title}: ${e.metricLabel}`),
        isAiGenerated: false,
      });
    } else {
      recommendations.push({
        id: `rec-${domain.id}`,
        title:
          domain.id === 'communication-delivery'
            ? 'Practice Voice-Enabled PDF Interview'
            : 'Complete Assigned PDF Interview',
        rationale:
          domain.score !== null
            ? `${domain.name} averages ${domain.score}%.`
            : 'Complete an assigned PDF interview to establish baseline evidence.',
        targetCompetencyId: domain.id,
        targetPage: 'practice',
        actionLabel: 'Interview Prep',
        evidenceCitations: domain.evidence.slice(0, 2).map((e) => `${e.title}: ${e.metricLabel}`),
        isAiGenerated: false,
      });
    }
  }

  const timeline: CompassTimelinePoint[] = [
    ...studentHistory.map((h) => ({
      id: `tl-${h.id}`,
      date: h.date,
      label: h.projectTitle,
      score: h.overallScore,
      sourceType: 'interview' as const,
    })),
    ...studentSubmissions.map((s) => ({
      id: `tl-${s.id}`,
      date: s.submittedAt,
      label: 'Coding Examination',
      score:
        s.totalMarks > 0
          ? Math.round(((s.finalScore ?? s.autoScore) / s.totalMarks) * 100)
          : 0,
      sourceType: 'coding-exam' as const,
    })),
    ...studentActivities
      .filter((k) => typeof k.score === 'number')
      .map((k) => ({
        id: `tl-${k.id}`,
        date: k.timestamp,
        label: `Quiz: ${k.topic}`,
        score: k.score as number,
        sourceType: 'knowledge' as const,
      })),
  ];

  const completedEvidenceCount = competencies.reduce((sum, c) => sum + c.evidence.length, 0);

  return {
    studentId: student.id,
    overallReadinessScore,
    competencies,
    strengths:
      strengths.length > 0
        ? strengths
        : ['Baseline evidence is still accumulating across assessments.'],
    skillGaps:
      skillGaps.length > 0
        ? skillGaps
        : ['No major competency gaps detected in current recorded evidence.'],
    recommendations,
    timeline,
    completedEvidenceCount,
  };
}

export interface ComputedCohortGap {
  skill: string;
  department: string;
  affectedCount: number;
  severity: 'High' | 'Medium';
  evidenceSource: string;
}

export function computeCohortSkillGaps(
  students: Student[],
  assessments: Assessment[],
  submissions: ExamSubmission[]
): ComputedCohortGap[] {
  const gaps: ComputedCohortGap[] = [];

  const lowCodeStudents = students.filter((s) => s.codeUnderstandingScore < 75);
  if (lowCodeStudents.length > 0) {
    gaps.push({
      skill: 'Technical Comprehension & Syllabus Mastery (<75%)',
      department: Array.from(new Set(lowCodeStudents.map((s) => s.department))).join(', '),
      affectedCount: lowCodeStudents.length,
      severity: lowCodeStudents.length >= 2 ? 'High' : 'Medium',
      evidenceSource: 'Technical Evaluation Scores',
    });
  }

  const lowDeliveryStudents = students.filter((s) => s.speakingDeliveryScore < 75);
  if (lowDeliveryStudents.length > 0) {
    gaps.push({
      skill: 'Structured Viva Communication & Delivery (<75%)',
      department: Array.from(new Set(lowDeliveryStudents.map((s) => s.department))).join(', '),
      affectedCount: lowDeliveryStudents.length,
      severity: lowDeliveryStudents.length >= 2 ? 'High' : 'Medium',
      evidenceSource: 'Speaking Delivery Evaluations',
    });
  }

  const proctorFlagged = submissions.filter((s) => s.proctorAlerts.length > 0);
  if (proctorFlagged.length > 0) {
    gaps.push({
      skill: 'Timed Examination Focus & Integrity Flags',
      department: Array.from(new Set(proctorFlagged.map((s) => s.batch))).join(', '),
      affectedCount: proctorFlagged.length,
      severity: 'Medium',
      evidenceSource: 'Coding Exam Proctor Telemetry',
    });
  }

  const lowExamSubs = submissions.filter(
    (s) => s.totalMarks > 0 && ((s.finalScore ?? s.autoScore) / s.totalMarks) * 100 < 75
  );
  if (lowExamSubs.length > 0) {
    gaps.push({
      skill: 'Automated Coding Test-Case Pass Rate (<75%)',
      department: Array.from(new Set(lowExamSubs.map((s) => s.batch))).join(', '),
      affectedCount: lowExamSubs.length,
      severity: 'High',
      evidenceSource: 'Graded Exam Submissions',
    });
  }

  const pendingReviews = assessments.filter((a) => a.reviewStatus === 'Pending Review');
  if (pendingReviews.length > 0) {
    gaps.push({
      skill: 'Unreviewed Viva Assessments Awaiting Faculty Sign-off',
      department: Array.from(new Set(pendingReviews.map((a) => a.department))).join(', '),
      affectedCount: pendingReviews.length,
      severity: pendingReviews.length >= 3 ? 'High' : 'Medium',
      evidenceSource: 'Assessment Review Queue',
    });
  }

  return gaps;
}
