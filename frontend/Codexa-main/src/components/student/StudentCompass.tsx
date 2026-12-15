import React, { useState } from 'react';
import {
  Compass,
  ArrowRight,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { CompassCompetency, CompassSnapshot, Student, StudentPage } from '../../types';
import { explainCompassProfile } from '../../services/geminiService';
import { PageHeader } from '../common/PageHeader';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { StatusBadge } from '../common/StatusBadge';

interface StudentCompassProps {
  student: Student;
  snapshot: CompassSnapshot;
  onNavigate: (page: StudentPage) => void;
}

export const StudentCompass: React.FC<StudentCompassProps> = ({
  student,
  snapshot,
  onNavigate,
}) => {
  const [selectedDomainId, setSelectedDomainId] = useState<string>(
    snapshot.competencies[0]?.id || ''
  );
  const lowestComp = [...snapshot.competencies]
    .filter((c) => typeof c.score === 'number')
    .sort((a, b) => (a.score || 0) - (b.score || 0))[0];

  const defaultSummary = lowestComp
    ? `${lowestComp.name}: ${lowestComp.score}% across ${lowestComp.evidence.length} item${lowestComp.evidence.length === 1 ? '' : 's'}.`
    : 'Complete an exam, interview, or Knowledge Hub check to build your baseline profile.';

  const [aiAdvisory, setAiAdvisory] = useState<{
    explanation: string;
    isAiGenerated: boolean;
    disclaimer: string;
  } | null>(null);
  const [loadingAdvisory, setLoadingAdvisory] = useState(false);

  const activeCompetency: CompassCompetency | undefined =
    snapshot.competencies.find((c) => c.id === selectedDomainId) || snapshot.competencies[0];

  const loadExplanation = async () => {
    setLoadingAdvisory(true);
    const res = await explainCompassProfile(student.name, snapshot);
    setAiAdvisory(res);
    setLoadingAdvisory(false);
  };

  return (
    <div className="space-y-3.5">
      <PageHeader
        title="Codexa Compass"
        actions={
          <Button variant="secondary" size="sm" onClick={loadExplanation} disabled={loadingAdvisory}>
            <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>{loadingAdvisory ? 'Analyzing...' : aiAdvisory ? 'Refresh AI Advisory' : 'AI Advisory'}</span>
          </Button>
        }
      />

      <div className="border border-[#E2E8F0] bg-white rounded-md px-3.5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <p className="type-body text-[#1E293B]">
          {loadingAdvisory
            ? 'Synthesizing competency patterns...'
            : aiAdvisory?.explanation || defaultSummary}
        </p>
        {aiAdvisory?.isAiGenerated && (
          <span className="type-meta shrink-0">AI guidance</span>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        <div className="lg:col-span-7 space-y-3.5">
          <Card padding="none" className="overflow-hidden">
            <div className="px-3.5 py-2 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between">
              <h2 className="type-section-title flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-[#475569]" />
                <span>Competency Map</span>
              </h2>
              {snapshot.overallReadinessScore !== null && (
                <span className="text-xs font-semibold text-[#0F172A] tabular-nums">
                  Composite: {snapshot.overallReadinessScore}%
                </span>
              )}
            </div>

            <div className="divide-y divide-[#E2E8F0]">
              {snapshot.competencies.map((comp) => {
                const selected = comp.id === activeCompetency?.id;
                const barColor =
                  comp.score === null
                    ? 'bg-[#CBD5E1]'
                    : comp.score >= 82
                    ? 'bg-[#183653]'
                    : comp.score >= 68
                    ? 'bg-[#D97706]'
                    : 'bg-[#DC2626]';

                return (
                  <button
                    key={comp.id}
                    type="button"
                    onClick={() => setSelectedDomainId(comp.id)}
                    className={`w-full text-left px-3.5 py-2 transition-colors cursor-pointer ${
                      selected ? 'bg-[#F8FAFC]' : 'bg-white hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-medium text-[13px] text-[#0F172A]">{comp.name}</span>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="type-meta tabular-nums">
                          {comp.evidence.length} ev
                        </span>
                        <span className="text-[13px] font-semibold text-[#0F172A] tabular-nums w-9 text-right">
                          {comp.score !== null ? `${comp.score}%` : '—'}
                        </span>
                      </div>
                    </div>
                    <div className="w-full h-1 bg-[#E2E8F0] rounded-full overflow-hidden mt-1.5">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: `${comp.score ?? 0}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </Card>

          <Card padding="sm" className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <span className="type-card-title block">Strengths</span>
              <ul className="space-y-1">
                {snapshot.strengths.slice(0, 3).map((item, idx) => (
                  <li key={idx} className="type-meta text-[#334155] flex items-start gap-1.5">
                    <span>•</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-1.5 sm:border-l sm:border-[#E2E8F0] sm:pl-3.5">
              <span className="type-card-title block">Skill Gaps</span>
              <ul className="space-y-1">
                {snapshot.skillGaps.slice(0, 3).map((item, idx) => (
                  <li key={idx} className="type-meta text-[#334155] flex items-start gap-1.5">
                    <span>•</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-5 space-y-3.5">
          {activeCompetency && (
            <Card padding="none" className="overflow-hidden">
              <div className="px-3.5 py-2 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-2">
                <h2 className="type-card-title truncate">{activeCompetency.name}</h2>
                <StatusBadge
                  status={activeCompetency.status}
                  type={
                    activeCompetency.status === 'Strong'
                      ? 'ready'
                      : activeCompetency.status === 'Developing'
                      ? 'marginal'
                      : activeCompetency.status === 'Needs Focus'
                      ? 'needs-practice'
                      : 'neutral'
                  }
                />
              </div>

              {activeCompetency.evidence.length === 0 ? (
                <p className="p-3.5 type-body text-[#64748B]">
                  No evidence recorded for this dimension.
                </p>
              ) : (
                <div className="divide-y divide-[#E2E8F0] max-h-48 overflow-y-auto">
                  {activeCompetency.evidence.map((ev) => (
                    <div key={ev.id} className="px-3.5 py-2 flex items-center justify-between gap-2 text-[13px]">
                      <div className="min-w-0">
                        <p className="font-medium text-[#0F172A] truncate">{ev.title}</p>
                        <p className="type-meta truncate">
                          {ev.metricLabel} · {ev.date}
                        </p>
                      </div>
                      <span className="font-semibold text-[#0F172A] tabular-nums shrink-0">
                        {ev.score}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          <Card padding="none" className="overflow-hidden">
            <div className="px-3.5 py-2 border-b border-[#E2E8F0] bg-[#F8FAFC]">
              <h2 className="type-card-title">Next Actions</h2>
            </div>
            <div className="divide-y divide-[#E2E8F0]">
              {snapshot.recommendations.map((rec) => (
                <div key={rec.id} className="px-3.5 py-2 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-[13px] text-[#0F172A] truncate">{rec.title}</p>
                    <p className="type-meta line-clamp-1">{rec.rationale}</p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onNavigate(rec.targetPage)}
                    className="shrink-0"
                  >
                    <span>Start</span>
                    <ArrowRight className="w-3 h-3 text-[#475569]" />
                  </Button>
                </div>
              ))}
            </div>
          </Card>

          {snapshot.timeline.length > 0 && (
            <Card padding="none" className="overflow-hidden">
              <div className="px-3.5 py-2 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between">
                <span className="type-card-title flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-[#475569]" />
                  Recent Activity
                </span>
                <span className="type-meta tabular-nums">{snapshot.timeline.length}</span>
              </div>
              <div className="divide-y divide-[#E2E8F0]">
                {snapshot.timeline.slice(0, 4).map((pt) => (
                  <div key={pt.id} className="px-3.5 py-1.5 flex items-center justify-between text-xs">
                    <span className="text-[#334155] truncate pr-2">{pt.label}</span>
                    <span className="font-medium text-[#0F172A] tabular-nums shrink-0">
                      {pt.score}%
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};
