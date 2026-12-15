import React, { useMemo, useState } from 'react';
import { Sparkles, ArrowRight, X } from 'lucide-react';
import { AdminPage, Assessment, Batch, ExamSubmission, Student } from '../../types';
import { adminHeaders } from '../../services/geminiService';
import { api, hasAuthToken } from '../../services/api';
import { computeCohortSkillGaps, ComputedCohortGap } from '../../utils/compassEngine';
import { PageHeader } from '../common/PageHeader';
import { StatStrip } from '../common/StatStrip';
import { Button } from '../common/Button';
import { StatusBadge } from '../common/StatusBadge';
import { Modal } from '../common/Modal';
import { Select } from '../common/FormControls';
import {
  TableContainer,
  TableWrapper,
  TableHead,
  TableBody,
  TableRow,
  TableTh,
  TableTd,
} from '../common/DataTable';

interface AdminCompassProps {
  students: Student[];
  assessments: Assessment[];
  batches: Batch[];
  submissions: ExamSubmission[];
  onSelectStudent: (student: Student) => void;
  onNavigate: (page: AdminPage) => void;
}

export const AdminCompass: React.FC<AdminCompassProps> = ({
  students,
  assessments,
  batches,
  submissions,
  onSelectStudent,
  onNavigate,
}) => {
  const [selectedBatch, setSelectedBatch] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Ready' | 'Marginal' | 'Needs Practice'>('all');
  const [aiBrief, setAiBrief] = useState<string | null>(null);
  const [loadingBrief, setLoadingBrief] = useState(false);
  const [inspectingGap, setInspectingGap] = useState<ComputedCohortGap | null>(null);

  const batchStudents = useMemo(
    () => students.filter((s) => selectedBatch === 'all' || s.batch === selectedBatch),
    [students, selectedBatch]
  );

  const filteredQueue = useMemo(
    () =>
      batchStudents
        .filter((s) => statusFilter === 'all' || s.readinessStatus === statusFilter)
        .sort((a, b) => a.codeUnderstandingScore - b.codeUnderstandingScore),
    [batchStudents, statusFilter]
  );

  const filteredAssessments = useMemo(
    () => assessments.filter((a) => selectedBatch === 'all' || a.batch === selectedBatch),
    [assessments, selectedBatch]
  );

  const filteredSubmissions = useMemo(
    () => submissions.filter((s) => selectedBatch === 'all' || s.batch === selectedBatch),
    [submissions, selectedBatch]
  );

  const cohortGaps = useMemo(
    () => computeCohortSkillGaps(batchStudents, filteredAssessments, filteredSubmissions),
    [batchStudents, filteredAssessments, filteredSubmissions]
  );

  const avgCode = batchStudents.length
    ? Math.round(
        batchStudents.reduce((s, x) => s + x.codeUnderstandingScore, 0) / batchStudents.length
      )
    : 0;
  const avgDelivery = batchStudents.length
    ? Math.round(
        batchStudents.reduce((s, x) => s + x.speakingDeliveryScore, 0) / batchStudents.length
      )
    : 0;
  const avgExam = filteredSubmissions.length
    ? Math.round(
        filteredSubmissions.reduce(
          (s, x) => s + (x.totalMarks > 0 ? ((x.finalScore ?? x.autoScore) / x.totalMarks) * 100 : 0),
          0
        ) / filteredSubmissions.length
      )
    : null;

  const readyCount = batchStudents.filter((s) => s.readinessStatus === 'Ready').length;
  const readyPct = batchStudents.length ? Math.round((readyCount / batchStudents.length) * 100) : 0;

  const generateCohortBrief = async () => {
    setLoadingBrief(true);
    try {
      if (hasAuthToken()) {
        const briefRes = await api.generateCohortBrief(selectedBatch === 'all' ? 'All' : selectedBatch);
        if (briefRes?.brief) {
          setAiBrief(briefRes.brief);
          setLoadingBrief(false);
          return;
        }
      }
      const res = await fetch('/api/admin/reports/summary', {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify({
          batchLabel: selectedBatch === 'all' ? 'All Batches' : selectedBatch,
          stats: {
            studentCount: batchStudents.length,
            readyPct,
            avgCode,
            avgDelivery,
          },
          skillGaps: cohortGaps,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setAiBrief(data.summary);
        setLoadingBrief(false);
        return;
      }
    } catch {}
    setAiBrief(
      `Cohort (${selectedBatch === 'all' ? 'All Batches' : selectedBatch}): ${readyPct}% Ready (${readyCount}/${batchStudents.length}). Top gap: ${cohortGaps[0]?.skill || 'None'}.`
    );
    setLoadingBrief(false);
  };

  return (
    <div className="space-y-3.5">
      <PageHeader
        title="Cohort Compass"
        actions={
          <div className="flex items-center gap-2">
            <Select
              value={selectedBatch}
              onChange={(e) => {
                setSelectedBatch(e.target.value);
                setAiBrief(null);
              }}
              aria-label="Filter by batch"
            >
              <option value="all">All Batches</option>
              {batches.map((b) => (
                <option key={b.id} value={b.name}>
                  {b.name}
                </option>
              ))}
            </Select>

            <Button variant="secondary" size="sm" onClick={generateCohortBrief} disabled={loadingBrief}>
              <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>{loadingBrief ? 'Analyzing...' : 'AI Cohort Brief'}</span>
            </Button>
          </div>
        }
      />

      {aiBrief && (
        <div className="bg-white border border-[#E2E8F0] rounded-md px-3.5 py-2 flex items-start justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <span className="type-card-title block">AI Cohort Brief</span>
            <p className="type-body whitespace-pre-line">{aiBrief}</p>
          </div>
          <button
            type="button"
            onClick={() => setAiBrief(null)}
            className="text-[#64748B] hover:text-[#0F172A] p-0.5 cursor-pointer shrink-0"
            aria-label="Dismiss brief"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <StatStrip
        items={[
          { label: 'Placement Ready', value: `${readyPct}%` },
          { label: 'Avg Code', value: `${avgCode}%` },
          { label: 'Avg Delivery', value: `${avgDelivery}%` },
          { label: 'Avg Exam', value: avgExam !== null ? `${avgExam}%` : '—' },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        <TableContainer className="lg:col-span-5 flex flex-col">
          <div className="px-3.5 py-2 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-2">
            <h2 className="type-section-title">Skill Gaps</h2>
            <Button variant="ghost" size="sm" onClick={() => onNavigate('pdf-materials')}>
              <span>Assign Material</span>
              <ArrowRight className="w-3 h-3" />
            </Button>
          </div>

          {cohortGaps.length === 0 ? (
            <p className="p-4 type-body text-[#64748B]">No gaps flagged for this cohort.</p>
          ) : (
            <TableWrapper>
              <TableHead>
                <tr>
                  <TableTh>Skill / Risk</TableTh>
                  <TableTh className="text-right">Flagged</TableTh>
                  <TableTh className="text-right">Severity</TableTh>
                </tr>
              </TableHead>
              <TableBody>
                {cohortGaps.map((gap, i) => (
                  <TableRow
                    key={i}
                    onClick={() => setInspectingGap(gap)}
                    className="cursor-pointer"
                  >
                    <TableTd className="font-medium text-[#0F172A]">{gap.skill}</TableTd>
                    <TableTd className="text-right tabular-nums text-[#0F172A]">
                      {gap.affectedCount}
                    </TableTd>
                    <TableTd className="text-right">
                      <StatusBadge
                        status={gap.severity}
                        type={gap.severity === 'High' ? 'needs-practice' : 'marginal'}
                      />
                    </TableTd>
                  </TableRow>
                ))}
              </TableBody>
            </TableWrapper>
          )}
        </TableContainer>

        <TableContainer className="lg:col-span-7 flex flex-col">
          <div className="px-3.5 py-2 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2">
            <h2 className="type-section-title">Student Support Queue</h2>
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              aria-label="Filter readiness status"
            >
              <option value="all">All Statuses</option>
              <option value="Needs Practice">Needs Practice</option>
              <option value="Marginal">Marginal</option>
              <option value="Ready">Ready</option>
            </Select>
          </div>

          <TableWrapper>
            <TableHead>
              <tr>
                <TableTh>Student</TableTh>
                {selectedBatch === 'all' && <TableTh>Batch</TableTh>}
                <TableTh className="text-right">Code</TableTh>
                <TableTh className="text-right">Delivery</TableTh>
                <TableTh>Status</TableTh>
                <TableTh className="text-right">Action</TableTh>
              </tr>
            </TableHead>
            <TableBody>
              {filteredQueue.map((std) => (
                <TableRow key={std.id}>
                  <TableTd className="font-medium text-[#0F172A] whitespace-nowrap">
                    {std.name}
                  </TableTd>
                  {selectedBatch === 'all' && (
                    <TableTd className="text-xs text-[#64748B] whitespace-nowrap">
                      {std.batch}
                    </TableTd>
                  )}
                  <TableTd className="text-right tabular-nums text-[#0F172A]">
                    {std.codeUnderstandingScore}%
                  </TableTd>
                  <TableTd className="text-right tabular-nums text-[#0F172A]">
                    {std.speakingDeliveryScore}%
                  </TableTd>
                  <TableTd>
                    <StatusBadge status={std.readinessStatus} />
                  </TableTd>
                  <TableTd className="text-right">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        onSelectStudent(std);
                        onNavigate('student-detail');
                      }}
                    >
                      Inspect
                    </Button>
                  </TableTd>
                </TableRow>
              ))}
            </TableBody>
          </TableWrapper>
        </TableContainer>
      </div>

      <Modal
        open={Boolean(inspectingGap)}
        onClose={() => setInspectingGap(null)}
        title={inspectingGap?.skill || ''}
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setInspectingGap(null)}>
              Close
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setInspectingGap(null);
                onNavigate('pdf-materials');
              }}
            >
              Assign Study Material
            </Button>
          </>
        }
      >
        {inspectingGap && (
          <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md space-y-1.5 text-[13px]">
            <div className="flex justify-between">
              <span className="text-[#64748B]">Affected Scope</span>
              <span className="font-medium text-[#0F172A]">{inspectingGap.department}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Flagged Students</span>
              <span className="font-medium text-[#0F172A] tabular-nums">{inspectingGap.affectedCount}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Evidence Source</span>
              <span className="font-medium text-[#0F172A]">{inspectingGap.evidenceSource}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Severity</span>
              <StatusBadge
                status={inspectingGap.severity}
                type={inspectingGap.severity === 'High' ? 'needs-practice' : 'marginal'}
              />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
