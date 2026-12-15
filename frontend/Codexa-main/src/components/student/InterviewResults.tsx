import React from 'react';
import {
  Award,
  RotateCcw,
  LayoutDashboard,
  HelpCircle,
  BookOpen,
  ArrowRight,
} from 'lucide-react';
import { InterviewResult, StudentPage } from '../../types';
import { PageHeader } from '../common/PageHeader';
import { StatStrip } from '../common/StatStrip';
import { Card } from '../common/Card';
import { Button } from '../common/Button';

interface InterviewResultsProps {
  result: InterviewResult;
  onNavigate: (page: StudentPage) => void;
  onPracticeAgain: () => void;
}

export const InterviewResults: React.FC<InterviewResultsProps> = ({
  result,
  onNavigate,
  onPracticeAgain,
}) => {
  return (
    <div className="space-y-3.5">
      <PageHeader
        title={result.projectTitle}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={onPracticeAgain}>
              <RotateCcw className="w-3.5 h-3.5 text-[#475569]" />
              <span>Practice Again</span>
            </Button>
            <Button variant="secondary" size="sm" onClick={() => onNavigate('history')}>
              <Award className="w-3.5 h-3.5 text-[#475569]" />
              <span>History</span>
            </Button>
            <Button size="sm" onClick={() => onNavigate('overview')}>
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>Overview</span>
            </Button>
          </>
        }
      />

      <StatStrip
        items={[
          { label: 'Overall Score', value: `${result.overallScore}/100` },
          { label: 'Technical Understanding', value: `${result.codeUnderstandingScore}%` },
          { label: 'Speaking Delivery', value: `${result.speakingDeliveryScore}%` },
        ]}
      />

      <Card padding="sm">
        <div className="flex items-center justify-between mb-2.5">
          <h2 className="type-section-title">Delivery Assessment</h2>
          <span className="type-meta tabular-nums">
            {result.date} · {result.deliveryMetrics.hasSpeechData === false ? 'Written Session' : 'Audio Captured'}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="p-2.5 bg-[#F8FAFC] rounded-md border border-[#E2E8F0]">
            <span className="type-meta block">Structure</span>
            <span className="type-body mt-0.5 block">{result.deliveryMetrics.structure}</span>
          </div>
          <div className="p-2.5 bg-[#F8FAFC] rounded-md border border-[#E2E8F0]">
            <span className="type-meta block">Pace</span>
            <span className="type-body mt-0.5 block tabular-nums">
              {result.deliveryMetrics.hasSpeechData === false
                ? 'Text input'
                : result.deliveryMetrics.pace}
            </span>
          </div>
          <div className="p-2.5 bg-[#F8FAFC] rounded-md border border-[#E2E8F0]">
            <span className="type-meta block">Session Detail</span>
            <span className="type-body mt-0.5 block">{result.deliveryMetrics.pauses}</span>
          </div>
          <div className="p-2.5 bg-[#F8FAFC] rounded-md border border-[#E2E8F0]">
            <span className="type-meta block">Speech Metrics</span>
            <span className="type-body mt-0.5 block">{result.deliveryMetrics.fillerWords}</span>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <Card padding="sm">
          <h2 className="type-section-title pb-2 border-b border-[#E2E8F0]">Strengths</h2>
          <ul className="mt-2.5 space-y-1.5">
            {result.strengths.map((s, idx) => (
              <li key={idx} className="flex items-start gap-2 type-body">
                <span>•</span>
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card padding="sm">
          <h2 className="type-section-title pb-2 border-b border-[#E2E8F0]">Areas to Improve</h2>
          <ul className="mt-2.5 space-y-1.5">
            {result.areasToImprove.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2 type-body">
                <span>•</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card padding="sm">
        <h2 className="type-section-title pb-2 border-b border-[#E2E8F0]">
          Question Breakdown
        </h2>

        <div className="mt-3 space-y-2.5">
          {result.answers.map((ans, idx) => (
            <div key={idx} className="p-3 bg-[#F8FAFC] rounded-md border border-[#E2E8F0] space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                <span className="type-card-title">Question {idx + 1}</span>
                <div className="flex items-center gap-2.5 type-meta tabular-nums">
                  <span>Technical: {ans.codeUnderstandingScore}%</span>
                  <span className="text-[#CBD5E1]">|</span>
                  <span>Delivery: {ans.speakingDeliveryScore}%</span>
                </div>
              </div>

              <p className="type-body text-[#0F172A]">{ans.questionText}</p>

              <div className="bg-white p-2.5 rounded border border-[#E2E8F0]">
                <span className="type-meta block mb-0.5">Response</span>
                <p className="type-body">{ans.studentAnswer}</p>
              </div>

              <div className="type-body flex items-start gap-1.5">
                <HelpCircle className="w-3.5 h-3.5 text-[#475569] shrink-0 mt-0.5" />
                <p>{ans.feedback}</p>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card padding="sm">
        <div className="flex items-center gap-1.5 mb-2.5">
          <BookOpen className="w-3.5 h-3.5 text-[#475569]" />
          <h2 className="type-section-title">Next Practice Topics</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {result.recommendedPracticeTopics.map((topic, idx) => (
            <div key={idx} className="px-3 py-2 bg-[#F8FAFC] rounded-md border border-[#E2E8F0] flex items-center justify-between gap-3">
              <span className="type-body text-[#0F172A]">{topic}</span>
              <button
                onClick={onPracticeAgain}
                className="text-xs text-[#2563EB] hover:underline font-medium cursor-pointer inline-flex items-center gap-1 shrink-0"
              >
                <span>Practice</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};
