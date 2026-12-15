import React from 'react';
import {
  ArrowRight,
  FileText,
  Award,
  FileCode2,
  Clock,
  AlertCircle,
} from 'lucide-react';
import {
  Student,
  AssignedPdfDocument,
  InterviewResult,
  StudentPage,
  ExamPaper,
  ExamSubmission,
  CompassSnapshot,
} from '../../types';
import { StatusBadge } from '../common/StatusBadge';
import { PageHeader } from '../common/PageHeader';
import { StatStrip } from '../common/StatStrip';
import { Card } from '../common/Card';
import { Button } from '../common/Button';

interface StudentOverviewProps {
  student: Student;
  documents: AssignedPdfDocument[];
  latestResult?: InterviewResult;
  papers: ExamPaper[];
  submissions: ExamSubmission[];
  compassSnapshot: CompassSnapshot;
  onNavigate: (page: StudentPage) => void;
}

export const StudentOverview: React.FC<StudentOverviewProps> = ({
  student,
  documents,
  latestResult,
  papers,
  submissions,
  compassSnapshot,
  onNavigate,
}) => {
  const assignedDocs = documents.filter(
    (doc) =>
      doc.assignedStudentIds?.includes(student.id) ||
      doc.assignedBatches?.includes(student.batch) ||
      doc.assignedBatches?.includes('all')
  );
  const primaryPdf = assignedDocs[0];

  const assignedPapers = papers.filter(
    (p) =>
      p.assignedBatches?.includes(student.batch) ||
      p.batch === student.batch ||
      p.assignedStudentIds?.includes(student.id)
  );
  const completedExamIds = new Set(
    submissions.filter((s) => s.studentId === student.id).map((s) => s.paperId)
  );
  const upcomingOrLivePapers = assignedPapers.filter(
    (p) => (p.status === 'published' || p.status === 'scheduled') && !completedExamIds.has(p.id)
  );
  const topRecommendation = compassSnapshot.recommendations[0];

  return (
    <div className="space-y-3.5">
      <PageHeader
        title="Overview"
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => onNavigate('exams')}>
              <FileCode2 className="w-3.5 h-3.5 text-[#475569]" />
              <span>Exams</span>
            </Button>
            <Button size="sm" onClick={() => onNavigate('practice')}>
              <span>Start Interview</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </>
        }
      />

      <StatStrip
        items={[
          {
            label: 'Technical Mastery',
            value: `${student.codeUnderstandingScore}%`,
            delta: `${student.completedSessions} sessions`,
          },
          {
            label: 'Speaking Delivery',
            value: `${student.speakingDeliveryScore}%`,
            delta:
              latestResult && latestResult.deliveryMetrics.hasSpeechData !== false
                ? latestResult.deliveryMetrics.pace
                : undefined,
          },
          {
            label: 'Compass Readiness',
            value:
              compassSnapshot.overallReadinessScore !== null
                ? `${compassSnapshot.overallReadinessScore}%`
                : '—',
            delta: `${compassSnapshot.completedEvidenceCount} evidence`,
          },
          {
            label: 'Completed',
            value: `${completedExamIds.size}E · ${student.completedSessions}V`,
            delta: student.lastActivity,
          },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        <Card padding="none" className="lg:col-span-6 overflow-hidden flex flex-col justify-between">
          <div>
            <div className="px-3.5 py-2 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#475569]" />
                <h2 className="type-section-title">Upcoming Queue</h2>
              </div>
              <span className="type-meta tabular-nums">{upcomingOrLivePapers.length} pending</span>
            </div>

            <div className="divide-y divide-[#E2E8F0]">
              {upcomingOrLivePapers.slice(0, 3).map((paper) => (
                <div
                  key={paper.id}
                  onClick={() => onNavigate('exams')}
                  className="px-3.5 py-2 hover:bg-[#F8FAFC] flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[13px] text-[#0F172A] truncate">{paper.name}</p>
                    <p className="type-meta tabular-nums">
                      {paper.examDate} · {paper.durationMinutes}m · {paper.totalMarks} marks
                    </p>
                  </div>
                  <StatusBadge status={paper.status === 'published' ? 'Live' : 'Scheduled'} />
                </div>
              ))}

              {topRecommendation && (
                <div className="px-3.5 py-2.5 bg-[#F8FAFC] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-[13px] text-[#0F172A] truncate">
                      {topRecommendation.title}
                    </p>
                    {compassSnapshot.skillGaps[0] && (
                      <p className="type-meta flex items-center gap-1 truncate mt-0.5">
                        <AlertCircle className="w-3 h-3 text-[#B45309] shrink-0" />
                        <span className="truncate">{compassSnapshot.skillGaps[0]}</span>
                      </p>
                    )}
                  </div>
                  <Button size="sm" onClick={() => onNavigate(topRecommendation.targetPage)} className="shrink-0">
                    {topRecommendation.actionLabel}
                  </Button>
                </div>
              )}

              {upcomingOrLivePapers.length === 0 && !topRecommendation && (
                <p className="px-3.5 py-4 type-body text-[#64748B]">No pending exams or actions.</p>
              )}
            </div>
          </div>

          <div className="px-3.5 py-2 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between">
            <button
              onClick={() => onNavigate('compass')}
              className="text-xs font-medium text-[#64748B] hover:text-[#0F172A] cursor-pointer"
            >
              Compass
            </button>
            <button
              onClick={() => onNavigate('exams')}
              className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
            >
              All exams
            </button>
          </div>
        </Card>

        <div className="lg:col-span-6 space-y-3">
          <Card padding="sm" className="space-y-2">
            {primaryPdf ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <FileText className="w-3.5 h-3.5 text-[#475569] shrink-0" />
                    <h2 className="type-card-title truncate">{primaryPdf.title}</h2>
                  </div>
                  <span className="type-meta tabular-nums shrink-0">
                    {assignedDocs.length} assigned
                  </span>
                </div>
                <p className="type-meta tabular-nums">
                  {primaryPdf.subject} · {primaryPdf.interviewQuestions?.length || 5} questions · {primaryPdf.pageCount} pages
                </p>
                <div className="flex items-center justify-between pt-2 border-t border-[#F1F5F9]">
                  <button
                    onClick={() => onNavigate('knowledge')}
                    className="text-xs font-medium text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                  >
                    Knowledge Hub
                  </button>
                  <button
                    onClick={() => onNavigate('practice')}
                    className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                  >
                    Start Interview
                  </button>
                </div>
              </>
            ) : (
              <div className="flex items-center justify-between py-1">
                <span className="type-card-title">No study PDFs assigned</span>
                <Button size="sm" variant="secondary" onClick={() => onNavigate('practice')}>
                  Practice
                </Button>
              </div>
            )}
          </Card>

          <Card padding="sm" className="space-y-2">
            {latestResult ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Award className="w-3.5 h-3.5 text-[#475569] shrink-0" />
                    <h2 className="type-card-title truncate">{latestResult.projectTitle}</h2>
                  </div>
                  <span className="text-xs font-semibold text-[#0F172A] tabular-nums shrink-0">
                    {latestResult.overallScore}/100
                  </span>
                </div>
                {latestResult.strengths[0] && (
                  <p className="type-body line-clamp-1">{latestResult.strengths[0]}</p>
                )}
                <div className="flex items-center justify-between pt-2 border-t border-[#F1F5F9]">
                  <button
                    onClick={() => onNavigate('history')}
                    className="text-xs font-medium text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                  >
                    History ({latestResult.date})
                  </button>
                  <button
                    onClick={() => onNavigate('results')}
                    className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                  >
                    View Breakdown
                  </button>
                </div>
              </>
            ) : (
              <div className="flex items-center justify-between py-1">
                <span className="type-card-title">No interviews completed</span>
                <Button size="sm" onClick={() => onNavigate('practice')}>
                  Start Interview
                </Button>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
};
