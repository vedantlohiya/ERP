import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Send,
  FileText,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ListChecks,
  Compass as CompassIcon,
} from 'lucide-react';
import {
  AssignedPdfDocument,
  KnowledgeActivity,
  KnowledgeCitation,
  KnowledgePracticeQuestion,
  Student,
  StudentPage,
} from '../../types';
import { askKnowledgeAssistant } from '../../services/geminiService';
import { api, hasAuthToken } from '../../services/api';
import { cachedAdvisoryRequest } from '../../utils/apiCache';
import { PageHeader } from '../common/PageHeader';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { EmptyState } from '../common/EmptyState';
import { SearchInput } from '../common/FormControls';
import { SegmentedTabs } from '../common/SegmentedTabs';

interface KnowledgeHubProps {
  student: Student;
  documents: AssignedPdfDocument[];
  onRecordActivity: (activity: KnowledgeActivity) => void;
  onNavigate: (page: StudentPage) => void;
}

type AssistantMode = 'qa' | 'explain' | 'summary' | 'locate' | 'quiz';

const ASSISTANT_MODES = [
  { id: 'qa', label: 'Ask' },
  { id: 'explain', label: 'Explain' },
  { id: 'locate', label: 'Locate' },
  { id: 'summary', label: 'Summarize' },
  { id: 'quiz', label: 'Practice Quiz' },
] as const;

export const KnowledgeHub: React.FC<KnowledgeHubProps> = ({
  student,
  documents,
  onRecordActivity,
  onNavigate,
}) => {
  const authorizedFallback = documents.filter(
    (doc) =>
      doc.assignedStudentIds?.includes(student.id) ||
      doc.assignedBatches?.includes(student.batch) ||
      doc.assignedBatches?.includes('all')
  );

  const [accessibleDocs, setAccessibleDocs] = useState<AssignedPdfDocument[]>(authorizedFallback);
  const [selectedDocId, setSelectedDocId] = useState<string>(authorizedFallback[0]?.id || '');
  const [mode, setMode] = useState<AssistantMode>('qa');
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const [responseState, setResponseState] = useState<{
    supported: boolean;
    answer: string;
    citations: KnowledgeCitation[];
    practiceQuestions: KnowledgePracticeQuestion[];
    isAiGenerated: boolean;
  } | null>(null);

  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  useEffect(() => {
    let mounted = true;
    async function fetchAuthorizedDocs() {
      try {
        const docs = await cachedAdvisoryRequest(
          `assigned-pdfs:${student.id}:${student.batch}`,
          async () => {
            if (hasAuthToken()) {
              const apiDocs = await api.getAssignedPdfs();
              if (Array.isArray(apiDocs) && apiDocs.length > 0) {
                return apiDocs as AssignedPdfDocument[];
              }
            }
            const res = await fetch(
              `/api/student/assigned-pdfs?studentId=${encodeURIComponent(
                student.id
              )}&batch=${encodeURIComponent(student.batch)}`
            );
            if (res.ok) {
              const data = await res.json();
              if (Array.isArray(data.documents) && data.documents.length > 0) {
                return data.documents as AssignedPdfDocument[];
              }
            }
            return null;
          },
          60_000
        );
        if (mounted && docs && docs.length > 0) {
          setAccessibleDocs(docs);
          if (!selectedDocId || !docs.some((d) => d.id === selectedDocId)) {
            setSelectedDocId(docs[0].id);
          }
          return;
        }
      } catch {}
      if (mounted) {
        setAccessibleDocs(authorizedFallback);
        if (!selectedDocId && authorizedFallback[0]) {
          setSelectedDocId(authorizedFallback[0].id);
        }
      }
    }
    fetchAuthorizedDocs();
    return () => {
      mounted = false;
    };
  }, [student.id, student.batch, documents.length]);

  const activeDoc = accessibleDocs.find((d) => d.id === selectedDocId) || accessibleDocs[0];

  const runAssistantQuery = async (overrideMode?: AssistantMode, overrideQuery?: string) => {
    if (!activeDoc) return;
    const effectiveMode = overrideMode || mode;
    const effectiveQuery =
      (overrideQuery ?? query).trim() ||
      (effectiveMode === 'summary'
        ? `Summarize key modules in ${activeDoc.title}`
        : effectiveMode === 'quiz'
        ? activeDoc.keyTopics[0] || activeDoc.title
        : '');

    if (!effectiveQuery) return;

    setIsLoading(true);
    setQuizSubmitted(false);
    setSelectedAnswers({});

    const result = await askKnowledgeAssistant({
      studentId: student.id,
      studentBatch: student.batch,
      document: activeDoc,
      query: effectiveQuery,
      mode: effectiveMode,
    });

    setResponseState(result);
    setIsLoading(false);

    if (result.supported && effectiveMode !== 'quiz') {
      onRecordActivity({
        id: `ka-${Date.now()}`,
        studentId: student.id,
        documentId: activeDoc.id,
        documentTitle: activeDoc.title,
        topic: effectiveQuery.slice(0, 60),
        activityType: effectiveMode === 'summary' ? 'summary' : 'qa',
        timestamp: 'Just now',
      });
    }
  };

  const handleSubmitQuiz = () => {
    if (!activeDoc || !responseState?.practiceQuestions.length) return;
    setQuizSubmitted(true);
    const total = responseState.practiceQuestions.length;
    const correct = responseState.practiceQuestions.filter(
      (q) => selectedAnswers[q.id] === q.correctIndex
    ).length;
    const pct = Math.round((correct / total) * 100);

    onRecordActivity({
      id: `ka-quiz-${Date.now()}`,
      studentId: student.id,
      documentId: activeDoc.id,
      documentTitle: activeDoc.title,
      topic: responseState.practiceQuestions[0]?.topic || activeDoc.subject,
      activityType: 'quiz',
      score: pct,
      timestamp: 'Just now',
    });
  };

  if (accessibleDocs.length === 0) {
    return (
      <div className="space-y-3.5">
        <PageHeader title="Knowledge Hub" />
        <EmptyState
          icon={<BookOpen className="w-4 h-4" />}
          title={`No study materials assigned to ${student.batch}`}
          action={
            <Button variant="secondary" onClick={() => onNavigate('overview')}>
              Back to Overview
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      <PageHeader
        title="Knowledge Hub"
        actions={
          <Button variant="secondary" size="sm" onClick={() => onNavigate('compass')}>
            <CompassIcon className="w-3.5 h-3.5 text-[#475569]" />
            <span>Compass</span>
          </Button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        <div className="lg:col-span-4 space-y-3">
          <Card padding="none" className="overflow-hidden">
            <div className="px-3.5 py-2 border-b border-[#E2E8F0] bg-[#F8FAFC]">
              <h2 className="type-card-title">Assigned Materials</h2>
            </div>
            <div className="divide-y divide-[#E2E8F0]">
              {accessibleDocs.map((doc) => {
                const selected = doc.id === activeDoc?.id;
                return (
                  <button
                    key={doc.id}
                    onClick={() => {
                      setSelectedDocId(doc.id);
                      setResponseState(null);
                      setQuizSubmitted(false);
                    }}
                    className={`w-full text-left px-3.5 py-2 transition-colors cursor-pointer flex items-start gap-2.5 ${
                      selected ? 'bg-[#F8FAFC]' : 'bg-white hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <FileText
                      className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                        selected ? 'text-[#2563EB]' : 'text-[#64748B]'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="font-medium text-[13px] text-[#0F172A] line-clamp-1">{doc.title}</p>
                      <p className="type-meta tabular-nums">
                        {doc.subject} · {doc.pageCount} pages
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </Card>

          {activeDoc && (
            <Card padding="sm" className="space-y-2">
              <h3 className="type-card-title">Topics</h3>
              <div className="flex flex-wrap gap-1.5">
                {activeDoc.keyTopics.map((topic) => (
                  <button
                    key={topic}
                    onClick={() => {
                      setMode('explain');
                      setQuery(topic);
                      runAssistantQuery('explain', topic);
                    }}
                    className="px-2 py-1 rounded text-xs text-[#334155] bg-[#F8FAFC] hover:bg-[#F1F5F9] hover:text-[#0F172A] border border-[#E2E8F0] transition-colors cursor-pointer truncate max-w-full"
                    title={`Explain ${topic}`}
                  >
                    {topic}
                  </button>
                ))}
              </div>
            </Card>
          )}
        </div>

        <div className="lg:col-span-8 space-y-3">
          {activeDoc && (
            <Card padding="sm" className="space-y-2.5">
              <div className="pb-2 border-b border-[#E2E8F0]">
                <h2 className="type-section-title truncate">{activeDoc.title}</h2>
              </div>

              <SegmentedTabs
                options={ASSISTANT_MODES}
                value={mode}
                onChange={(nextMode) => {
                  setMode(nextMode);
                  if (nextMode === 'summary' || nextMode === 'quiz') {
                    runAssistantQuery(
                      nextMode,
                      nextMode === 'summary'
                        ? `Summarize ${activeDoc.title}`
                        : activeDoc.keyTopics[0] || activeDoc.title
                    );
                  }
                }}
              />

              <form
                autoComplete="off"
                onSubmit={(e) => {
                  e.preventDefault();
                  runAssistantQuery();
                }}
                className="flex flex-col sm:flex-row gap-2"
              >
                <SearchInput
                  containerClassName="flex-1"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={
                    mode === 'locate'
                      ? 'Find section covering a concept...'
                      : mode === 'explain'
                      ? 'Concept to explain from syllabus...'
                      : mode === 'quiz'
                      ? 'Topic for 3 grounded questions...'
                      : 'Ask strictly from this study material...'
                  }
                />
                <Button type="submit" disabled={isLoading}>
                  <Send className="w-3.5 h-3.5" />
                  <span>{isLoading ? 'Searching...' : 'Run'}</span>
                </Button>
              </form>
            </Card>
          )}

          {responseState && (
            <Card padding="sm" className="space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E2E8F0]">
                <div className="flex items-center gap-1.5">
                  {!responseState.supported && (
                    <AlertCircle className="w-3.5 h-3.5 text-[#B45309]" />
                  )}
                  <h3 className="type-card-title">
                    {responseState.supported ? 'Response' : 'Not Covered in Assigned Material'}
                  </h3>
                </div>
                <span className="type-meta">
                  {responseState.isAiGenerated ? 'AI-assisted' : 'Document excerpt'}
                </span>
              </div>

              <div className="p-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] type-body whitespace-pre-line text-[#0F172A]">
                {responseState.answer}
              </div>

              {responseState.practiceQuestions.length > 0 && (
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between">
                    <h4 className="type-card-title flex items-center gap-1.5">
                      <ListChecks className="w-3.5 h-3.5 text-[#475569]" />
                      <span>Practice Check</span>
                    </h4>
                    {quizSubmitted && (
                      <span className="type-meta text-[#15803D]">Recorded in Compass</span>
                    )}
                  </div>

                  {responseState.practiceQuestions.map((pq, idx) => {
                    const picked = selectedAnswers[pq.id];
                    return (
                      <div
                        key={pq.id}
                        className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="type-card-title">
                            {idx + 1}. {pq.question}
                          </p>
                          <span className="type-meta shrink-0">{pq.sectionLabel}</span>
                        </div>

                        <div className="space-y-1">
                          {pq.options.map((opt, optIdx) => {
                            const isPicked = picked === optIdx;
                            const isCorrect = optIdx === pq.correctIndex;
                            let cls = 'bg-white border-[#E2E8F0] text-[#334155] hover:border-[#CBD5E1]';
                            if (quizSubmitted) {
                              if (isCorrect) cls = 'bg-white border-[#16A34A] text-[#15803D]';
                              else if (isPicked) cls = 'bg-white border-[#DC2626] text-[#B91C1C]';
                            } else if (isPicked) {
                              cls = 'bg-white border-[#2563EB] text-[#0F172A] font-medium';
                            }

                            return (
                              <button
                                key={optIdx}
                                type="button"
                                disabled={quizSubmitted}
                                onClick={() =>
                                  setSelectedAnswers((prev) => ({ ...prev, [pq.id]: optIdx }))
                                }
                                className={`w-full text-left px-2.5 py-1.5 rounded border text-[13px] flex items-center justify-between gap-2 cursor-pointer transition-colors ${cls}`}
                              >
                                <span>{opt}</span>
                                {quizSubmitted && isCorrect && (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                                )}
                                {quizSubmitted && isPicked && !isCorrect && (
                                  <XCircle className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>

                        {quizSubmitted && (
                          <p className="type-meta text-[#475569] pt-0.5">{pq.explanation}</p>
                        )}
                      </div>
                    );
                  })}

                  {!quizSubmitted && (
                    <div className="flex justify-end">
                      <Button
                        size="sm"
                        onClick={handleSubmitQuiz}
                        disabled={
                          Object.keys(selectedAnswers).length < responseState.practiceQuestions.length
                        }
                      >
                        Check Answers
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};
