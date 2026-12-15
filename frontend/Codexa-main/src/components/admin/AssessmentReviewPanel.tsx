import React from 'react';
import { CheckCircle2, Save } from 'lucide-react';
import { Assessment } from '../../types';
import { StatusBadge } from '../common/StatusBadge';
import { Button } from '../common/Button';
import { FieldLabel, Textarea } from '../common/FormControls';

interface AssessmentReviewPanelProps {
  assessment: Assessment;
  notes: string;
  onNotesChange: (notes: string) => void;
  onApprove: () => void;
  actionLabel?: string;
}

export const AssessmentReviewPanel: React.FC<AssessmentReviewPanelProps> = ({
  assessment,
  notes,
  onNotesChange,
  onApprove,
  actionLabel = 'Save & Mark Reviewed',
}) => {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E2E8F0]">
        <span className="type-card-title">{assessment.projectTitle}</span>
        <div className="flex items-center gap-2.5">
          <span className="type-meta">{assessment.type}</span>
          <StatusBadge status={assessment.reviewStatus} />
        </div>
      </div>

      <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-md grid grid-cols-3 divide-x divide-[#E2E8F0]">
        <div className="p-2.5 text-center">
          <span className="type-meta block">Technical</span>
          <span className="text-base font-semibold text-[#0F172A] tabular-nums block">
            {assessment.codeUnderstanding}%
          </span>
        </div>
        <div className="p-2.5 text-center">
          <span className="type-meta block">Delivery</span>
          <span className="text-base font-semibold text-[#0F172A] tabular-nums block">
            {assessment.speakingDelivery}%
          </span>
        </div>
        <div className="p-2.5 text-center">
          <span className="type-meta block">Overall</span>
          <span className="text-base font-semibold text-[#0F172A] tabular-nums block">
            {assessment.score}/100
          </span>
        </div>
      </div>

      <div className="bg-[#F8FAFC] p-3 rounded-md border border-[#E2E8F0] space-y-1">
        <span className="type-card-title block">Questions</span>
        <p className="type-body">{assessment.questionSummary}</p>
      </div>

      <div className="bg-[#F8FAFC] p-3 rounded-md border border-[#E2E8F0] space-y-1">
        <span className="type-card-title block">Candidate Response</span>
        <p className="type-body">"{assessment.studentResponseSnippet}"</p>
      </div>

      <div className="p-3 bg-[#F8FAFC] rounded-md border border-[#E2E8F0] space-y-1">
        <span className="type-card-title block">Evaluation Summary</span>
        <p className="type-body text-[#334155]">{assessment.aiEvaluationSummary}</p>
      </div>

      <div className="space-y-1.5 pt-1">
        <FieldLabel>Faculty Notes</FieldLabel>
        <Textarea
          rows={3}
          value={notes}
          onChange={(e) => onNotesChange(e.target.value)}
          placeholder="Evaluation notes..."
        />
        {assessment.reviewedBy && (
          <p className="text-xs font-medium text-[#15803D] flex items-center gap-1.5 pt-0.5">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Reviewed by {assessment.reviewedBy}</span>
          </p>
        )}
      </div>

      <div className="flex justify-end pt-1">
        <Button type="button" variant="primary" size="sm" onClick={onApprove}>
          <Save className="w-3.5 h-3.5" />
          <span>{actionLabel}</span>
        </Button>
      </div>
    </div>
  );
};
