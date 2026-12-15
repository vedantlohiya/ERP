import React, { useState } from 'react';
import {
  Plus,
  FileText,
  Users,
  Eye,
  Edit,
  Trash2,
  FileCheck,
} from 'lucide-react';
import { ExamPaper, ExamSubmission, Batch, Student, AdminPage } from '../../types';
import { AddPaperModal } from './AddPaperModal';
import { PaperPreviewModal } from './PaperPreviewModal';
import { PageHeader } from '../common/PageHeader';
import { EmptyState } from '../common/EmptyState';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';
import { StatusBadge } from '../common/StatusBadge';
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
} from '../common/DataTable';

interface PaperManagementProps {
  papers: ExamPaper[];
  submissions: ExamSubmission[];
  batches: Batch[];
  students: Student[];
  onSavePaper: (paper: ExamPaper) => void;
  onDeletePaper: (paperId: string) => void;
  onOpenSubmissions: (paper: ExamPaper) => void;
  onToggleReleaseResults: (paperId: string) => void;
  onNavigate: (page: AdminPage) => void;
}

const STATUS_TABS = [
  { id: 'all', label: 'All' },
  { id: 'published', label: 'Live' },
  { id: 'scheduled', label: 'Scheduled' },
  { id: 'draft', label: 'Draft' },
  { id: 'completed', label: 'Completed' },
] as const;

export const PaperManagement: React.FC<PaperManagementProps> = ({
  papers,
  submissions,
  batches,
  onSavePaper,
  onDeletePaper,
  onOpenSubmissions,
  onToggleReleaseResults,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'scheduled' | 'draft' | 'completed'>('all');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingPaper, setEditingPaper] = useState<ExamPaper | null>(null);

  const [assigningPaper, setAssigningPaper] = useState<ExamPaper | null>(null);
  const [selectedBatchesForAssign, setSelectedBatchesForAssign] = useState<string[]>([]);
  const [previewPaper, setPreviewPaper] = useState<ExamPaper | null>(null);

  const availableBatchNames = batches.map((b) => b.name);

  const filteredPapers = papers.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.subject.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const handleOpenAssignModal = (paper: ExamPaper) => {
    setAssigningPaper(paper);
    setSelectedBatchesForAssign(paper.assignedBatches || [paper.batch]);
  };

  const handleSaveAssignment = () => {
    if (!assigningPaper) return;
    const updated: ExamPaper = {
      ...assigningPaper,
      assignedBatches: selectedBatchesForAssign,
      batch: selectedBatchesForAssign[0] || assigningPaper.batch,
    };
    onSavePaper(updated);
    setAssigningPaper(null);
  };

  return (
    <div className="space-y-3.5">
      <PageHeader
        title="Coding Papers"
        actions={
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setEditingPaper(null);
              setIsAddModalOpen(true);
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Paper</span>
          </Button>
        }
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <SearchInput
          containerClassName="flex-1 max-w-sm"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search by title or subject..."
        />
        <SegmentedTabs options={STATUS_TABS} value={statusFilter} onChange={setStatusFilter} />
      </div>

      {filteredPapers.length === 0 ? (
        <EmptyState icon={<FileText className="w-4 h-4" />} title="No question papers found" />
      ) : (
        <TableContainer>
          <TableWrapper>
            <TableHead>
              <tr>
                <TableTh>Assessment</TableTh>
                <TableTh>Schedule &amp; Spec</TableTh>
                <TableTh>Batches</TableTh>
                <TableTh>Status</TableTh>
                <TableTh className="text-right">Actions</TableTh>
              </tr>
            </TableHead>
            <TableBody>
              {filteredPapers.map((paper) => {
                const paperSubmissions = submissions.filter((s) => s.paperId === paper.id);
                const statusLabel =
                  paper.status === 'published'
                    ? 'Live'
                    : paper.status === 'scheduled'
                    ? 'Scheduled'
                    : paper.status === 'completed'
                    ? 'Completed'
                    : 'Draft';

                return (
                  <TableRow key={paper.id}>
                    <TableTd>
                      <span className="font-medium text-[#0F172A] block">{paper.name}</span>
                      <span className="type-meta">{paper.subject}</span>
                    </TableTd>
                    <TableTd className="text-xs text-[#64748B] whitespace-nowrap tabular-nums">
                      {paper.examDate} · {paper.questions.length} Qs / {paper.totalMarks}M / {paper.durationMinutes}m
                    </TableTd>
                    <TableTd className="text-xs text-[#334155]">
                      {paper.assignedBatches?.join(', ') || paper.batch}
                    </TableTd>
                    <TableTd>
                      <div className="flex flex-col items-start gap-0.5">
                        <StatusBadge
                          status={statusLabel}
                          type={
                            paper.status === 'published' || paper.status === 'completed'
                              ? 'ready'
                              : 'neutral'
                          }
                        />
                        <span className="type-meta">
                          {paper.resultsReleased ? 'Released' : 'Withheld'}
                        </span>
                      </div>
                    </TableTd>
                    <TableTd className="text-right">
                      <div className="inline-flex items-center gap-1.5 justify-end">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => onOpenSubmissions(paper)}
                        >
                          <FileCheck className="w-3.5 h-3.5 text-[#475569]" />
                          <span>Submissions ({paperSubmissions.length})</span>
                        </Button>

                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleOpenAssignModal(paper)}
                        >
                          <Users className="w-3.5 h-3.5 text-[#475569]" />
                          <span>Assign</span>
                        </Button>

                        <button
                          onClick={() => setPreviewPaper(paper)}
                          className="p-1.5 text-[#475569] bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] rounded-md transition-colors cursor-pointer"
                          title="Preview paper"
                          aria-label="Preview paper"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>

                        <button
                          onClick={() => {
                            setEditingPaper(paper);
                            setIsAddModalOpen(true);
                          }}
                          className="p-1.5 text-[#475569] bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] rounded-md transition-colors cursor-pointer"
                          title="Edit paper"
                          aria-label="Edit paper"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>

                        <Button
                          variant={paper.resultsReleased ? 'secondary' : 'primary'}
                          size="sm"
                          onClick={() => onToggleReleaseResults(paper.id)}
                        >
                          {paper.resultsReleased ? 'Withhold' : 'Release'}
                        </Button>

                        {papers.length > 1 && (
                          <button
                            onClick={() => onDeletePaper(paper.id)}
                            className="p-1.5 text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-md transition-colors cursor-pointer"
                            title="Delete paper"
                            aria-label="Delete paper"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </TableTd>
                  </TableRow>
                );
              })}
            </TableBody>
          </TableWrapper>
        </TableContainer>
      )}

      {isAddModalOpen && (
        <AddPaperModal
          isOpen={isAddModalOpen}
          onClose={() => {
            setIsAddModalOpen(false);
            setEditingPaper(null);
          }}
          onSavePaper={onSavePaper}
          existingPaper={editingPaper}
          availableBatches={availableBatchNames}
        />
      )}

      <Modal
        open={Boolean(assigningPaper)}
        onClose={() => setAssigningPaper(null)}
        title="Assign Assessment"
        subtitle={assigningPaper?.name}
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setAssigningPaper(null)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={handleSaveAssignment}>
              Save
            </Button>
          </>
        }
      >
        <div className="space-y-2">
          {availableBatchNames.map((batch) => {
            const isChecked = selectedBatchesForAssign.includes(batch);
            return (
              <label
                key={batch}
                className={`flex items-center justify-between p-2.5 rounded-md border text-[13px] cursor-pointer ${
                  isChecked ? 'bg-[#EFF6FF]/60 border-[#2563EB]' : 'bg-[#F8FAFC] border-[#E2E8F0]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedBatchesForAssign([...selectedBatchesForAssign, batch]);
                      } else {
                        setSelectedBatchesForAssign(
                          selectedBatchesForAssign.filter((b) => b !== batch)
                        );
                      }
                    }}
                    className="accent-[#183653]"
                  />
                  <span className="font-medium text-[#0F172A]">{batch}</span>
                </div>
              </label>
            );
          })}
        </div>
      </Modal>

      <PaperPreviewModal paper={previewPaper} onClose={() => setPreviewPaper(null)} />
    </div>
  );
};
