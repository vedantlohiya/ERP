import React from 'react';
import { ExamPaper } from '../../types';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';

interface PaperPreviewModalProps {
  paper: {
    name: string;
    subject: string;
    durationMinutes: number;
    totalMarks: number;
    questions: ExamPaper['questions'];
  } | null;
  onClose: () => void;
}

export const PaperPreviewModal: React.FC<PaperPreviewModalProps> = ({ paper, onClose }) => {
  return (
    <Modal
      open={Boolean(paper)}
      onClose={onClose}
      title={paper?.name || 'Untitled Paper'}
      subtitle={paper ? `${paper.subject || '—'} · ${paper.durationMinutes} min · ${paper.totalMarks} marks` : undefined}
      maxWidthClass="max-w-3xl"
      footer={
        <Button variant="primary" size="sm" onClick={onClose}>
          Close
        </Button>
      }
    >
      {paper && (
        <div className="space-y-3">
          {paper.questions.map((q, idx) => (
            <div key={q.id || idx} className="p-3 border border-[#E2E8F0] rounded-md space-y-2 bg-[#F8FAFC]">
              <div className="flex justify-between items-start gap-3">
                <h4 className="type-card-title">
                  Q{idx + 1}. {q.title}
                </h4>
                <span className="type-meta tabular-nums text-[#0F172A] shrink-0">
                  {q.marks} Marks
                </span>
              </div>
              <p className="type-body">{q.problemStatement}</p>
              {q.sampleInputsOutputs[0] && (
                <div className="text-xs bg-white border border-[#E2E8F0] p-2.5 rounded font-mono text-[#334155] space-y-1">
                  <div>
                    <strong className="font-medium">Input:</strong> {q.sampleInputsOutputs[0].input}
                  </div>
                  <div>
                    <strong className="font-medium">Output:</strong> {q.sampleInputsOutputs[0].output}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
};
