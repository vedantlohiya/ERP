import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ShieldCheck,
  FileCode2,
  Save,
  UserCheck,
  AlertTriangle,
  Check,
} from 'lucide-react';
import { ExamPaper, ExamSubmission } from '../../types';
import { EmptyState } from '../common/EmptyState';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { StatusBadge } from '../common/StatusBadge';
import { FieldLabel, Input, SearchInput, Textarea } from '../common/FormControls';

interface ExamSubmissionsReviewProps {
  paper: ExamPaper;
  submissions: ExamSubmission[];
  onBack: () => void;
  onUpdateSubmission: (submission: ExamSubmission) => void;
  onToggleReleaseResults: (paperId: string) => void;
}

export const ExamSubmissionsReview: React.FC<ExamSubmissionsReviewProps> = ({
  paper,
  submissions,
  onBack,
  onUpdateSubmission,
  onToggleReleaseResults,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string>(
    submissions[0]?.id || ''
  );
  const [manualMarks, setManualMarks] = useState<number>(0);
  const [facultyNotes, setFacultyNotes] = useState<string>('');
  const [saveSuccess, setSaveSuccess] = useState(false);

  const filteredSubmissions = submissions.filter((s) => {
    return (
      s.studentName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.rollNumber.toLowerCase().includes(searchTerm.toLowerCase())
    );
  });

  const activeSubmission =
    submissions.find((s) => s.id === selectedSubmissionId) || submissions[0];

  React.useEffect(() => {
    if (activeSubmission) {
      setManualMarks(activeSubmission.finalScore || activeSubmission.autoScore);
      setFacultyNotes(activeSubmission.facultyNotes || '');
      setSaveSuccess(false);
    }
  }, [selectedSubmissionId, activeSubmission?.id]);

  const handleSaveEvaluation = () => {
    if (!activeSubmission) return;

    const updated: ExamSubmission = {
      ...activeSubmission,
      manualMarksOverride: manualMarks,
      finalScore: manualMarks,
      facultyNotes,
      status: 'reviewed',
      evaluatedBy: 'Dr. Marcus Vance',
      evaluationDate: 'Today',
    };

    onUpdateSubmission(updated);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  const formatSeconds = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}m ${s < 10 ? '0' : ''}${s}s`;
  };

  return (
    <div className="space-y-3.5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-2 border-b border-[#E2E8F0]">
        <div className="flex items-center gap-2">
          <button
            onClick={onBack}
            className="p-1.5 text-[#64748B] hover:text-[#0F172A] hover:bg-white border border-transparent hover:border-[#E2E8F0] rounded-md transition-colors cursor-pointer"
            aria-label="Back to coding papers"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <h1 className="type-page-title">{paper.name}</h1>
        </div>

        <Button
          variant={paper.resultsReleased ? 'secondary' : 'primary'}
          size="sm"
          onClick={() => onToggleReleaseResults(paper.id)}
          className="shrink-0"
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>{paper.resultsReleased ? 'Results Released' : 'Release Results'}</span>
        </Button>
      </div>

      {submissions.length === 0 ? (
        <EmptyState icon={<FileCode2 className="w-4 h-4" />} title="No submissions yet" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          <div className="lg:col-span-4 space-y-2.5">
            <SearchInput
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search candidate..."
            />

            <Card padding="none" className="divide-y divide-[#E2E8F0] max-h-[640px] overflow-y-auto">
              {filteredSubmissions.map((sub) => {
                const isSelected = sub.id === (activeSubmission?.id || '');
                return (
                  <button
                    key={sub.id}
                    onClick={() => setSelectedSubmissionId(sub.id)}
                    className={`w-full text-left px-3 py-2.5 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#F8FAFC]' : 'bg-white hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="type-card-title">{sub.studentName}</p>
                      <span className="text-xs font-semibold text-[#0F172A] tabular-nums">
                        {sub.finalScore ?? sub.autoScore}/{sub.totalMarks}
                      </span>
                    </div>

                    <div className="flex items-center justify-between mt-0.5 type-meta tabular-nums">
                      <span>{sub.rollNumber} · {sub.batch}</span>
                      <span>{formatSeconds(sub.timeSpentSeconds)}</span>
                    </div>

                    <div className="flex items-center justify-between mt-1.5 text-xs">
                      <StatusBadge
                        status={sub.status === 'reviewed' ? 'Reviewed' : 'Pending'}
                        type={sub.status === 'reviewed' ? 'ready' : 'pending'}
                      />

                      {sub.proctorAlerts.length > 0 ? (
                        <span className="text-[#B91C1C] flex items-center gap-1 tabular-nums">
                          <AlertTriangle className="w-3 h-3" />
                          {sub.proctorAlerts.length} flag(s)
                        </span>
                      ) : (
                        <span className="text-[#64748B]">Clean</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </Card>
          </div>

          {activeSubmission && (
            <div className="lg:col-span-8 space-y-3">
              <Card padding="sm" className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="type-section-title">{activeSubmission.studentName}</h2>
                    <span className="type-meta tabular-nums">{activeSubmission.rollNumber}</span>
                  </div>
                  <p className="type-meta tabular-nums mt-0.5">
                    {activeSubmission.submittedAt} · {formatSeconds(activeSubmission.timeSpentSeconds)}
                  </p>
                </div>

                <div className="text-right">
                  <span className="type-meta block">Score</span>
                  <span className="text-lg font-semibold text-[#0F172A] tabular-nums">
                    {manualMarks} / {activeSubmission.totalMarks}
                  </span>
                </div>
              </Card>

              <Card padding="sm">
                <h3 className="type-card-title flex items-center gap-1.5 mb-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#475569]" />
                  <span>Proctoring Log</span>
                </h3>

                {activeSubmission.proctorAlerts.length === 0 ? (
                  <p className="type-body text-[#64748B]">No integrity alerts recorded.</p>
                ) : (
                  <div className="space-y-1.5">
                    {activeSubmission.proctorAlerts.map((pa) => (
                      <div
                        key={pa.id}
                        className="p-2.5 bg-[#F8FAFC] border border-[#FECACA] rounded-md text-xs flex items-center justify-between text-[#B91C1C]"
                      >
                        <div className="flex items-center gap-2">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>{pa.message}</span>
                        </div>
                        <span className="tabular-nums">T+{pa.timestamp}</span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <div className="space-y-2.5">
                {activeSubmission.answers.map((ans, idx) => {
                  const correspondingQ = paper.questions.find((q) => q.id === ans.questionId);
                  return (
                    <Card key={ans.questionId || idx} padding="none" className="overflow-hidden">
                      <div className="bg-[#F8FAFC] border-b border-[#E2E8F0] px-3.5 py-2 flex items-center justify-between text-[13px]">
                        <span className="font-medium text-[#0F172A] truncate">
                          Q{idx + 1}: {correspondingQ?.title || 'Coding Problem'}
                        </span>
                        <div className="flex items-center gap-2.5 shrink-0 text-xs tabular-nums">
                          <span className="uppercase text-[#64748B]">{ans.language}</span>
                          <span className="text-[#0F172A] font-medium">
                            {ans.testCasesPassed}/{ans.totalTestCases} Passed
                          </span>
                        </div>
                      </div>

                      <pre className="bg-[#0F172A] text-[#E2E8F0] p-3.5 font-mono text-xs overflow-x-auto leading-relaxed">
                        {ans.code}
                      </pre>

                      <div className="px-3.5 py-2 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 type-meta font-mono">
                        <span>Runtime: <strong className="text-[#0F172A]">{ans.runtimeMs} ms</strong></span>
                        <span>Memory: <strong className="text-[#0F172A]">{ans.memoryMb} MB</strong></span>
                      </div>
                    </Card>
                  );
                })}
              </div>

              <Card padding="sm" className="space-y-3">
                <h3 className="type-section-title flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-[#475569]" />
                  <span>Evaluation</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <FieldLabel>Final Marks</FieldLabel>
                    <Input
                      type="number"
                      value={manualMarks}
                      onChange={(e) => setManualMarks(Number(e.target.value))}
                      max={activeSubmission.totalMarks}
                      min={0}
                      className="font-medium tabular-nums"
                    />
                    <span className="type-meta tabular-nums mt-1 block">
                      Auto: {activeSubmission.autoScore}/{activeSubmission.totalMarks}
                    </span>
                  </div>

                  <div className="sm:col-span-2">
                    <FieldLabel>Feedback</FieldLabel>
                    <Textarea
                      rows={2}
                      value={facultyNotes}
                      onChange={(e) => setFacultyNotes(e.target.value)}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2.5 border-t border-[#E2E8F0]">
                  {saveSuccess ? (
                    <span className="text-xs font-medium text-[#15803D] flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" /> Saved
                    </span>
                  ) : (
                    <span className="type-meta">
                      {activeSubmission.status === 'reviewed' ? 'Reviewed' : 'Pending sign-off'}
                    </span>
                  )}

                  <Button variant="primary" size="sm" onClick={handleSaveEvaluation}>
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Evaluation</span>
                  </Button>
                </div>
              </Card>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
