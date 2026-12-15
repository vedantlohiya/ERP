import React, { useState } from 'react';
import { Eye, FileCheck2 } from 'lucide-react';
import { Assessment } from '../../types';
import { StatusBadge } from '../common/StatusBadge';
import { PageHeader } from '../common/PageHeader';
import { EmptyState } from '../common/EmptyState';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';
import { SegmentedTabs } from '../common/SegmentedTabs';
import { SearchInput } from '../common/FormControls';
import {
  TableContainer,
  TableWrapper,
  TableHead,
  TableBody,
  TableRow,
  TableTh,
  TableTd,
  PaginationBar,
} from '../common/DataTable';
import { AssessmentReviewPanel } from './AssessmentReviewPanel';

interface AssessmentsListProps {
  assessments: Assessment[];
  onUpdateAssessment: (updated: Assessment) => void;
  showToast: (title: string, message?: string) => void;
  defaultStatusFilter?: 'all' | 'Pending Review' | 'Faculty Reviewed';
}

export const AssessmentsList: React.FC<AssessmentsListProps> = ({
  assessments,
  onUpdateAssessment,
  showToast,
  defaultStatusFilter = 'all',
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Pending Review' | 'Faculty Reviewed'>(defaultStatusFilter);
  const [selectedAssessment, setSelectedAssessment] = useState<Assessment | null>(null);
  const [activeNotes, setActiveNotes] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  React.useEffect(() => {
    setStatusFilter(defaultStatusFilter);
    setPage(1);
  }, [defaultStatusFilter]);

  const pendingCount = assessments.filter((a) => a.reviewStatus === 'Pending Review').length;

  const filteredAssessments = assessments.filter((a) => {
    const matchSearch =
      a.studentName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      a.rollNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      a.projectTitle.toLowerCase().includes(searchTerm.toLowerCase());
    const matchStatus = statusFilter === 'all' || a.reviewStatus === statusFilter;
    return matchSearch && matchStatus;
  });

  const totalPages = Math.max(1, Math.ceil(filteredAssessments.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedAssessments = filteredAssessments.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleOpenDetail = (asm: Assessment) => {
    setSelectedAssessment(asm);
    setActiveNotes(asm.facultyNotes || '');
  };

  const handleMarkReviewed = () => {
    if (!selectedAssessment) return;
    const updated: Assessment = {
      ...selectedAssessment,
      reviewStatus: 'Faculty Reviewed',
      facultyNotes: activeNotes,
      reviewedBy: 'Dr. Marcus Vance',
    };
    onUpdateAssessment(updated);
    setSelectedAssessment(updated);
    showToast('Assessment Reviewed', `Marked ${selectedAssessment.studentName} as reviewed.`);
  };

  return (
    <div className="space-y-3.5">
      <PageHeader
        title="Assessments"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              containerClassName="w-44 sm:w-52"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              placeholder="Search student or syllabus..."
            />

            <SegmentedTabs
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
              options={[
                { id: 'all', label: `All (${assessments.length})` },
                { id: 'Pending Review', label: `Pre-Viva (${pendingCount})` },
                { id: 'Faculty Reviewed', label: 'Reviewed' },
              ]}
            />
          </div>
        }
      />

      {filteredAssessments.length === 0 ? (
        <EmptyState icon={<FileCheck2 className="w-4 h-4" />} title="No assessments found" />
      ) : (
        <TableContainer>
          <TableWrapper>
            <TableHead>
              <tr>
                <TableTh>Candidate</TableTh>
                <TableTh>Syllabus / Track</TableTh>
                <TableTh>Mode</TableTh>
                <TableTh>Date</TableTh>
                <TableTh className="text-right">Code</TableTh>
                <TableTh className="text-right">Delivery</TableTh>
                <TableTh className="text-right">Score</TableTh>
                <TableTh>Status</TableTh>
                <TableTh className="text-right">Action</TableTh>
              </tr>
            </TableHead>
            <TableBody>
              {paginatedAssessments.map((asm) => (
                <TableRow key={asm.id}>
                  <TableTd>
                    <span className="font-medium text-[#0F172A]">{asm.studentName}</span>
                    <span className="type-meta ml-2">{asm.rollNumber}</span>
                  </TableTd>
                  <TableTd className="text-[#334155] max-w-[200px] truncate">
                    {asm.projectTitle}
                  </TableTd>
                  <TableTd className="text-xs text-[#475569]">{asm.type}</TableTd>
                  <TableTd className="type-meta tabular-nums">{asm.completionDate}</TableTd>
                  <TableTd className="text-right text-[#0F172A] tabular-nums">
                    {asm.codeUnderstanding}%
                  </TableTd>
                  <TableTd className="text-right text-[#0F172A] tabular-nums">
                    {asm.speakingDelivery}%
                  </TableTd>
                  <TableTd className="text-right font-medium text-[#0F172A] tabular-nums">
                    {asm.score}/100
                  </TableTd>
                  <TableTd>
                    <StatusBadge status={asm.reviewStatus} />
                  </TableTd>
                  <TableTd className="text-right">
                    <Button variant="secondary" size="sm" onClick={() => handleOpenDetail(asm)}>
                      <Eye className="w-3.5 h-3.5 text-[#475569]" />
                      <span>Review</span>
                    </Button>
                  </TableTd>
                </TableRow>
              ))}
            </TableBody>
          </TableWrapper>
          <PaginationBar
            page={safePage}
            totalPages={totalPages}
            totalItems={filteredAssessments.length}
            onPageChange={setPage}
          />
        </TableContainer>
      )}

      <Modal
        open={Boolean(selectedAssessment)}
        onClose={() => setSelectedAssessment(null)}
        title={
          selectedAssessment
            ? `${selectedAssessment.studentName} (${selectedAssessment.rollNumber})`
            : ''
        }
        maxWidthClass="max-w-2xl"
      >
        {selectedAssessment && (
          <AssessmentReviewPanel
            assessment={selectedAssessment}
            notes={activeNotes}
            onNotesChange={setActiveNotes}
            onApprove={handleMarkReviewed}
            actionLabel="Save & Mark Reviewed"
          />
        )}
      </Modal>
    </div>
  );
};
