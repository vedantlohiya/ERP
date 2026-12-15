import React, { useState } from 'react';
import { Users, ArrowRight, Plus } from 'lucide-react';
import { Student, Assessment, Batch, AdminPage } from '../../types';
import { PageHeader } from '../common/PageHeader';
import { StatStrip } from '../common/StatStrip';
import { StatusBadge } from '../common/StatusBadge';
import { EmptyState } from '../common/EmptyState';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { SearchInput, Select } from '../common/FormControls';
import {
  TableContainer,
  TableWrapper,
  TableHead,
  TableBody,
  TableRow,
  TableTh,
  TableTd,
} from '../common/DataTable';

interface AdminOverviewProps {
  students: Student[];
  assessments: Assessment[];
  batches: Batch[];
  onSelectStudent: (student: Student) => void;
  onNavigate: (page: AdminPage) => void;
}

export const AdminOverview: React.FC<AdminOverviewProps> = ({
  students,
  assessments,
  batches,
  onSelectStudent,
  onNavigate,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedBatch, setSelectedBatch] = useState('all');

  const totalEnrolled = batches.reduce((sum, b) => sum + b.totalStudents, 0);
  const avgReadiness = batches.length
    ? Math.round(batches.reduce((sum, b) => sum + b.averageReadiness, 0) / batches.length)
    : 0;
  const needsPracticeTotal = batches.reduce((sum, b) => sum + b.needsPracticeCount, 0);
  const pendingCount = assessments.filter((a) => a.reviewStatus === 'Pending Review').length;

  const filteredStudents = students.filter((s) => {
    const matchesSearch =
      s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.rollNumber.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesBatch = selectedBatch === 'all' || s.batch === selectedBatch;
    return matchesSearch && matchesBatch;
  });

  return (
    <div className="space-y-3.5">
      <PageHeader
        title="Placement Overview"
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => onNavigate('papers')}>
              <Plus className="w-3.5 h-3.5 text-[#475569]" />
              <span>Coding Papers</span>
            </Button>
            <Button variant="primary" size="sm" onClick={() => onNavigate('previva')}>
              <span>Pre-Viva Queue ({pendingCount})</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </>
        }
      />

      <StatStrip
        items={[
          { label: 'Enrolled Students', value: totalEnrolled, delta: `${batches.length} cohorts` },
          { label: 'Pending Pre-Viva', value: pendingCount, delta: `${assessments.length} total` },
          {
            label: 'Avg. Readiness',
            value: `${avgReadiness}%`,
            delta: avgReadiness >= 75 ? 'On target' : undefined,
            deltaTone: avgReadiness >= 75 ? 'positive' : 'neutral',
          },
          {
            label: 'Needs Practice',
            value: needsPracticeTotal,
            tone: needsPracticeTotal > 0 ? 'negative' : 'default',
            delta: `${Math.round((needsPracticeTotal / Math.max(1, totalEnrolled)) * 100)}% cohort`,
            deltaTone: needsPracticeTotal > 0 ? 'negative' : 'neutral',
          },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        <TableContainer className="lg:col-span-8 flex flex-col">
          <div className="px-3.5 py-2 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="type-section-title">Candidates</h2>

            <div className="flex items-center gap-2">
              <SearchInput
                containerClassName="flex-1 sm:w-44"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search name or roll..."
              />
              <Select value={selectedBatch} onChange={(e) => setSelectedBatch(e.target.value)}>
                <option value="all">All Batches</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.name}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {filteredStudents.length === 0 ? (
            <div className="p-3.5">
              <EmptyState icon={<Users className="w-4 h-4" />} title="No matching candidates" />
            </div>
          ) : (
            <TableWrapper>
              <TableHead>
                <tr>
                  <TableTh>Candidate</TableTh>
                  <TableTh>Batch</TableTh>
                  <TableTh className="text-right">Code</TableTh>
                  <TableTh className="text-right">Delivery</TableTh>
                  <TableTh>Status</TableTh>
                  <TableTh className="text-right">Action</TableTh>
                </tr>
              </TableHead>
              <TableBody>
                {filteredStudents.slice(0, 6).map((student) => (
                  <TableRow key={student.id}>
                    <TableTd>
                      <span className="font-medium text-[#0F172A]">{student.name}</span>
                      <span className="type-meta ml-2">{student.rollNumber}</span>
                    </TableTd>
                    <TableTd className="text-[#64748B] text-xs">{student.batch}</TableTd>
                    <TableTd className="text-right text-[#0F172A] tabular-nums">
                      {student.codeUnderstandingScore}%
                    </TableTd>
                    <TableTd className="text-right text-[#0F172A] tabular-nums">
                      {student.speakingDeliveryScore}%
                    </TableTd>
                    <TableTd>
                      <StatusBadge status={student.readinessStatus} />
                    </TableTd>
                    <TableTd className="text-right">
                      <button
                        onClick={() => onSelectStudent(student)}
                        className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                      >
                        Inspect
                      </button>
                    </TableTd>
                  </TableRow>
                ))}
              </TableBody>
            </TableWrapper>
          )}

          <div className="px-3.5 py-2 border-t border-[#E2E8F0] bg-[#F8FAFC] text-right mt-auto">
            <button
              onClick={() => onNavigate('students')}
              className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
            >
              All students
            </button>
          </div>
        </TableContainer>

        <Card padding="none" className="lg:col-span-4 flex flex-col overflow-hidden">
          <div className="px-3.5 py-2 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between">
            <h2 className="type-section-title">Recent Assessments</h2>
            <button
              onClick={() => onNavigate('assessments')}
              className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
            >
              All
            </button>
          </div>

          <div className="divide-y divide-[#E2E8F0]">
            {assessments.slice(0, 6).map((a) => (
              <div
                key={a.id}
                onClick={() => onNavigate('assessments')}
                className="px-3.5 py-2 cursor-pointer hover:bg-[#F8FAFC] transition-colors space-y-0.5"
              >
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-medium text-[#0F172A] truncate pr-2">{a.studentName}</span>
                  <span className="font-medium text-[#0F172A] tabular-nums shrink-0">{a.score}%</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="type-meta truncate">{a.projectTitle}</span>
                  <StatusBadge status={a.reviewStatus} />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
};
