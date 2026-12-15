import React, { useState } from 'react';
import { FileCode2, Lock, Play, Award, FileCheck } from 'lucide-react';
import { ExamPaper, ExamSubmission, Student, StudentPage } from '../../types';
import { PageHeader } from '../common/PageHeader';
import { EmptyState } from '../common/EmptyState';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';
import { StatusBadge } from '../common/StatusBadge';
import { SegmentedTabs } from '../common/SegmentedTabs';
import {
  TableContainer,
  TableWrapper,
  TableHead,
  TableBody,
  TableRow,
  TableTh,
  TableTd,
} from '../common/DataTable';

interface StudentExamsProps {
  student: Student;
  papers: ExamPaper[];
  submissions: ExamSubmission[];
  onStartExam: (paper: ExamPaper) => void;
  onNavigate: (page: StudentPage) => void;
}

export const StudentExams: React.FC<StudentExamsProps> = ({
  student,
  papers,
  submissions,
  onStartExam,
  onNavigate,
}) => {
  const [filter, setFilter] = useState<'live' | 'upcoming' | 'completed' | 'all'>('live');
  const [selectedSubmissionReceipt, setSelectedSubmissionReceipt] = useState<{
    paper: ExamPaper;
    submission: ExamSubmission;
  } | null>(null);

  const studentAssignedPapers = papers.filter((p) => {
    return (
      p.assignedBatches?.includes(student.batch) ||
      p.batch === student.batch ||
      p.assignedStudentIds?.includes(student.id)
    );
  });

  const getSubmissionForPaper = (paperId: string) => {
    return submissions.find((s) => s.paperId === paperId && s.studentId === student.id);
  };

  const livePapers = studentAssignedPapers.filter(
    (p) => p.status === 'published' && !getSubmissionForPaper(p.id)
  );
  const scheduledPapers = studentAssignedPapers.filter((p) => p.status === 'scheduled');
  const completedPapers = studentAssignedPapers.filter(
    (p) => !!getSubmissionForPaper(p.id) || p.status === 'completed'
  );

  const filteredPapers =
    filter === 'live'
      ? livePapers
      : filter === 'upcoming'
      ? scheduledPapers
      : filter === 'completed'
      ? completedPapers
      : studentAssignedPapers;

  return (
    <div className="space-y-3.5">
      <PageHeader
        title="Assigned Exams"
        actions={
          <Button variant="secondary" size="sm" onClick={() => onNavigate('performance')}>
            <Award className="w-3.5 h-3.5 text-[#475569]" />
            <span>Leaderboard</span>
          </Button>
        }
      />

      <SegmentedTabs
        value={filter}
        onChange={setFilter}
        options={[
          { id: 'live', label: `Live (${livePapers.length})` },
          { id: 'upcoming', label: `Scheduled (${scheduledPapers.length})` },
          { id: 'completed', label: `Completed (${completedPapers.length})` },
          { id: 'all', label: `All (${studentAssignedPapers.length})` },
        ]}
      />

      {filteredPapers.length === 0 ? (
        <EmptyState
          icon={<FileCode2 className="w-4 h-4" />}
          title="No examinations in this view"
          action={
            filter !== 'all' ? (
              <Button variant="secondary" size="sm" onClick={() => setFilter('all')}>
                View all papers
              </Button>
            ) : undefined
          }
        />
      ) : (
        <TableContainer>
          <TableWrapper>
            <TableHead>
              <tr>
                <TableTh>Assessment</TableTh>
                <TableTh>Subject</TableTh>
                <TableTh>Schedule</TableTh>
                <TableTh className="text-right">Details</TableTh>
                <TableTh>Status</TableTh>
                <TableTh className="text-right">Action</TableTh>
              </tr>
            </TableHead>
            <TableBody>
              {filteredPapers.map((paper) => {
                const submission = getSubmissionForPaper(paper.id);
                const isLive = paper.status === 'published' && !submission;
                const isScheduled = paper.status === 'scheduled';
                const isCompleted = !!submission || paper.status === 'completed';

                return (
                  <TableRow key={paper.id}>
                    <TableTd className="font-medium text-[#0F172A]">{paper.name}</TableTd>
                    <TableTd className="text-[#475569]">{paper.subject}</TableTd>
                    <TableTd className="text-xs text-[#64748B] whitespace-nowrap tabular-nums">
                      {paper.examDate} · {paper.startTime}–{paper.endTime}
                    </TableTd>
                    <TableTd className="text-right text-xs text-[#475569] tabular-nums whitespace-nowrap">
                      {paper.questions.length} Qs · {paper.durationMinutes}m · {paper.totalMarks}M
                    </TableTd>
                    <TableTd>
                      {isLive && <StatusBadge status="Live" type="ready" />}
                      {isScheduled && <StatusBadge status="Scheduled" type="neutral" />}
                      {isCompleted && <StatusBadge status="Submitted" type="ready" />}
                    </TableTd>
                    <TableTd className="text-right">
                      {isLive && (
                        <Button size="sm" onClick={() => onStartExam(paper)}>
                          <Play className="w-3 h-3 fill-current" />
                          <span>Start Exam</span>
                        </Button>
                      )}
                      {isScheduled && (
                        <span className="inline-flex items-center gap-1 type-meta tabular-nums">
                          <Lock className="w-3 h-3 text-[#94A3B8]" />
                          <span>{paper.startTime}</span>
                        </span>
                      )}
                      {isCompleted && submission && (
                        <div className="inline-flex items-center gap-2.5">
                          <span className="text-xs font-semibold text-[#0F172A] tabular-nums">
                            {submission.finalScore ?? submission.autoScore}/{submission.totalMarks}
                          </span>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setSelectedSubmissionReceipt({ paper, submission })}
                          >
                            <FileCheck className="w-3.5 h-3.5 text-[#475569]" />
                            <span>Transcript</span>
                          </Button>
                        </div>
                      )}
                    </TableTd>
                  </TableRow>
                );
              })}
            </TableBody>
          </TableWrapper>
        </TableContainer>
      )}

      <Modal
        open={Boolean(selectedSubmissionReceipt)}
        onClose={() => setSelectedSubmissionReceipt(null)}
        title={selectedSubmissionReceipt?.paper.name || ''}
        subtitle={
          selectedSubmissionReceipt
            ? `${student.name} (${student.rollNumber}) · ${student.batch}`
            : undefined
        }
        maxWidthClass="max-w-2xl"
        footer={<Button onClick={() => setSelectedSubmissionReceipt(null)}>Close</Button>}
      >
        {selectedSubmissionReceipt && (
          <div className="space-y-3">
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-md p-3 flex items-center justify-between">
              <div>
                <span className="type-meta">Score</span>
                <div className="text-lg font-semibold text-[#0F172A] tabular-nums">
                  {selectedSubmissionReceipt.submission.finalScore} /{' '}
                  {selectedSubmissionReceipt.submission.totalMarks}
                </div>
              </div>
              <StatusBadge
                status={
                  selectedSubmissionReceipt.submission.proctorAlerts.length === 0
                    ? 'Clean Session'
                    : `${selectedSubmissionReceipt.submission.proctorAlerts.length} Flag(s)`
                }
                type={
                  selectedSubmissionReceipt.submission.proctorAlerts.length === 0
                    ? 'ready'
                    : 'needs-practice'
                }
              />
            </div>

            {selectedSubmissionReceipt.submission.facultyNotes && (
              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-md p-2.5 type-body">
                {selectedSubmissionReceipt.submission.facultyNotes}
              </div>
            )}

            <div className="space-y-2.5">
              {selectedSubmissionReceipt.submission.answers.map((ans, idx) => (
                <div key={idx} className="p-2.5 border border-[#E2E8F0] rounded-md bg-white space-y-2">
                  <div className="flex justify-between items-center text-[13px]">
                    <span className="font-semibold text-[#0F172A]">Question {idx + 1}</span>
                    <span className="text-xs text-[#475569] tabular-nums">
                      {ans.testCasesPassed}/{ans.totalTestCases} Passed · {ans.score} Marks
                    </span>
                  </div>
                  <pre className="bg-[#0F172A] text-[#E2E8F0] p-2.5 rounded font-mono text-xs overflow-x-auto max-h-36">
                    {ans.code}
                  </pre>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
