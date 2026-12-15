import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { Student, Assessment, Batch, ExamSubmission } from '../../types';
import { computeCohortSkillGaps } from '../../utils/compassEngine';
import { PageHeader } from '../common/PageHeader';
import { StatStrip } from '../common/StatStrip';
import { Button } from '../common/Button';
import { StatusBadge } from '../common/StatusBadge';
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

interface ReportsViewProps {
  students: Student[];
  assessments: Assessment[];
  batches: Batch[];
  submissions: ExamSubmission[];
  showToast: (title: string, message?: string) => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  students,
  assessments,
  batches,
  submissions,
  showToast,
}) => {
  const [selectedBatch, setSelectedBatch] = useState('all');

  const filteredAssessments = assessments.filter(
    (a) => selectedBatch === 'all' || a.batch === selectedBatch
  );
  const filteredStudents = students.filter(
    (s) => selectedBatch === 'all' || s.batch === selectedBatch
  );
  const filteredSubmissions = submissions.filter(
    (s) => selectedBatch === 'all' || s.batch === selectedBatch
  );

  const avgTechnical = filteredAssessments.length
    ? Math.round(
        filteredAssessments.reduce((sum, a) => sum + a.codeUnderstanding, 0) /
          filteredAssessments.length
      )
    : 0;
  const avgSpeaking = filteredAssessments.length
    ? Math.round(
        filteredAssessments.reduce((sum, a) => sum + a.speakingDelivery, 0) /
          filteredAssessments.length
      )
    : 0;
  const readyCount = filteredStudents.filter((s) => s.readinessStatus === 'Ready').length;
  const readyPct = filteredStudents.length ? Math.round((readyCount / filteredStudents.length) * 100) : 0;

  const skillGaps = computeCohortSkillGaps(filteredStudents, filteredAssessments, filteredSubmissions);

  const departments = Array.from(new Set(students.map((s) => s.department))).map((dept) => {
    const deptStudents = filteredStudents.filter((s) => s.department === dept);
    const count = deptStudents.length;
    const avgCode = count
      ? Math.round(deptStudents.reduce((sum, s) => sum + s.codeUnderstandingScore, 0) / count)
      : 0;
    const avgDel = count
      ? Math.round(deptStudents.reduce((sum, s) => sum + s.speakingDeliveryScore, 0) / count)
      : 0;
    const ready = deptStudents.filter((s) => s.readinessStatus === 'Ready').length;
    return { dept, count, avgCode, avgDel, ready };
  });

  const handleExportCSV = () => {
    const headers = [
      'Candidate Name',
      'Roll Number',
      'Department',
      'Batch',
      'Project Title',
      'Assessment Type',
      'Completion Date',
      'Score',
      'Code Understanding %',
      'Speaking Delivery %',
      'Review Status',
      'Faculty Reviewer',
    ];

    const rows = filteredAssessments.map((a) => [
      `"${a.studentName.replace(/"/g, '""')}"`,
      `"${a.rollNumber}"`,
      `"${a.department}"`,
      `"${a.batch}"`,
      `"${a.projectTitle.replace(/"/g, '""')}"`,
      `"${a.type}"`,
      `"${a.completionDate}"`,
      a.score,
      a.codeUnderstanding,
      a.speakingDelivery,
      `"${a.reviewStatus}"`,
      `"${(a.reviewedBy || 'Pending').replace(/"/g, '""')}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute(
      'download',
      `codexa_readiness_report_${selectedBatch.replace(/\s+/g, '_')}_${Date.now()}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast('CSV Exported', `Exported ${rows.length} records.`);
  };

  return (
    <div className="space-y-3.5">
      <PageHeader
        title="Reports"
        actions={
          <div className="flex items-center gap-2">
            <Select
              value={selectedBatch}
              onChange={(e) => setSelectedBatch(e.target.value)}
              aria-label="Filter report batch"
            >
              <option value="all">All Batches</option>
              {batches.map((b) => (
                <option key={b.id} value={b.name}>
                  {b.name}
                </option>
              ))}
            </Select>
            <Button size="sm" onClick={handleExportCSV}>
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </Button>
          </div>
        }
      />

      <StatStrip
        items={[
          { label: 'Evaluated Vivas', value: filteredAssessments.length },
          { label: 'Avg Code', value: `${avgTechnical}%` },
          { label: 'Avg Delivery', value: `${avgSpeaking}%` },
          { label: 'Placement Ready', value: `${readyPct}%` },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        <TableContainer>
          <div className="px-3.5 py-2 border-b border-[#E2E8F0] bg-[#F8FAFC]">
            <h2 className="type-section-title">Departments</h2>
          </div>
          <TableWrapper>
            <TableHead>
              <tr>
                <TableTh>Department</TableTh>
                <TableTh className="text-right">Students</TableTh>
                <TableTh className="text-right">Code</TableTh>
                <TableTh className="text-right">Delivery</TableTh>
                <TableTh className="text-right">Ready</TableTh>
              </tr>
            </TableHead>
            <TableBody>
              {departments.map((d) => (
                <TableRow key={d.dept}>
                  <TableTd className="font-medium text-[#0F172A]">{d.dept}</TableTd>
                  <TableTd className="text-right tabular-nums text-[#475569]">{d.count}</TableTd>
                  <TableTd className="text-right tabular-nums text-[#0F172A]">{d.avgCode}%</TableTd>
                  <TableTd className="text-right tabular-nums text-[#0F172A]">{d.avgDel}%</TableTd>
                  <TableTd className="text-right tabular-nums text-[#0F172A]">
                    {d.ready}/{d.count}
                  </TableTd>
                </TableRow>
              ))}
            </TableBody>
          </TableWrapper>
        </TableContainer>

        <TableContainer>
          <div className="px-3.5 py-2 border-b border-[#E2E8F0] bg-[#F8FAFC]">
            <h2 className="type-section-title">Flagged Gaps</h2>
          </div>
          {skillGaps.length === 0 ? (
            <p className="p-4 type-body text-[#64748B]">No cohort skill gaps flagged in current records.</p>
          ) : (
            <TableWrapper>
              <TableHead>
                <tr>
                  <TableTh>Skill Gap</TableTh>
                  <TableTh className="text-right">Flagged</TableTh>
                  <TableTh className="text-right">Severity</TableTh>
                </tr>
              </TableHead>
              <TableBody>
                {skillGaps.map((gap, idx) => (
                  <TableRow key={idx}>
                    <TableTd className="font-medium text-[#0F172A]">{gap.skill}</TableTd>
                    <TableTd className="text-right tabular-nums text-[#475569]">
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
      </div>
    </div>
  );
};
