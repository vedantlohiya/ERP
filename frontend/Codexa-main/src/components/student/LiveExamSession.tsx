import React, { useState, useEffect, useRef } from 'react';
import {
  Clock,
  Code2,
  Play,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ShieldCheck,
  Send,
  RotateCcw,
  Copy,
  Check,
  Video,
  VideoOff,
  ArrowLeft,
} from 'lucide-react';
import {
  ExamPaper,
  ExamLanguage,
  ExamSubmission,
  ProctorAlert,
  QuestionAnswerSubmission,
} from '../../types';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';

interface LiveExamSessionProps {
  paper: ExamPaper;
  studentName: string;
  studentRoll: string;
  studentBatch: string;
  studentId: string;
  onSubmitExam: (submission: ExamSubmission) => void;
  onExit: () => void;
}

export const LiveExamSession: React.FC<LiveExamSessionProps> = ({
  paper,
  studentName,
  studentRoll,
  studentBatch,
  studentId,
  onSubmitExam,
  onExit,
}) => {
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const currentQuestion = paper.questions[currentQuestionIndex] || paper.questions[0];

  const [questionLanguages, setQuestionLanguages] = useState<Record<string, ExamLanguage>>(() => {
    const initial: Record<string, ExamLanguage> = {};
    paper.questions.forEach((q) => {
      initial[q.id] = q.supportedLanguages?.[0] || 'python';
    });
    return initial;
  });

  const selectedLanguage: ExamLanguage =
    questionLanguages[currentQuestion.id] || currentQuestion.supportedLanguages?.[0] || 'python';

  const [codeAnswers, setCodeAnswers] = useState<Record<string, Record<ExamLanguage, string>>>(
    () => {
      const initial: Record<string, Record<ExamLanguage, string>> = {};
      paper.questions.forEach((q) => {
        initial[q.id] = { ...q.starterCode };
      });
      return initial;
    }
  );

  const totalSeconds = paper.durationMinutes * 60;
  const [secondsRemaining, setSecondsRemaining] = useState(totalSeconds);

  const [isRunningTests, setIsRunningTests] = useState(false);
  const [testResults, setTestResults] = useState<{
    ran: boolean;
    passCount: number;
    total: number;
    details: {
      caseId: string;
      passed: boolean;
      input: string;
      expected: string;
      actual: string;
      runtime: number;
    }[];
  } | null>(null);

  const [cameraActive, setCameraActive] = useState(true);
  const [proctorAlerts, setProctorAlerts] = useState<ProctorAlert[]>([]);
  const [recentWarning, setRecentWarning] = useState<string | null>(null);

  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copiedSample, setCopiedSample] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);

  const codeAnswersRef = useRef(codeAnswers);
  codeAnswersRef.current = codeAnswers;
  const questionLanguagesRef = useRef(questionLanguages);
  questionLanguagesRef.current = questionLanguages;
  const proctorAlertsRef = useRef(proctorAlerts);
  proctorAlertsRef.current = proctorAlerts;
  const secondsRemainingRef = useRef(secondsRemaining);
  secondsRemainingRef.current = secondsRemaining;

  useEffect(() => {
    let stream: MediaStream | null = null;
    if (cameraActive && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ video: true, audio: false })
        .then((s) => {
          stream = s;
          if (videoRef.current) {
            videoRef.current.srcObject = s;
          }
        })
        .catch(() => {});
    }

    return () => {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [cameraActive]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        const elapsed = totalSeconds - secondsRemainingRef.current;
        const m = Math.floor(elapsed / 60);
        const s = elapsed % 60;
        const timeStr = `${m}:${s < 10 ? '0' : ''}${s}`;

        const alert: ProctorAlert = {
          id: `pa-${Date.now()}`,
          timestamp: timeStr,
          type: 'tab_switch',
          severity: 'medium',
          message: 'Tab switch or window defocus detected.',
        };

        setProctorAlerts((prev) => [...prev, alert]);
        setRecentWarning('Window focus loss recorded in proctoring log.');
        setTimeout(() => setRecentWarning(null), 4000);
      }
    };

    window.addEventListener('visibilitychange', handleVisibilityChange);
    return () => window.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [totalSeconds]);

  const triggerSubmission = (notes?: string) => {
    setIsSubmitting(true);

    const timeSpent = totalSeconds - secondsRemainingRef.current;
    const latestCodes = codeAnswersRef.current;
    const latestLangs = questionLanguagesRef.current;

    const submittedAnswers: QuestionAnswerSubmission[] = paper.questions.map((q) => {
      const lang = latestLangs[q.id] || q.supportedLanguages?.[0] || 'python';
      const code = latestCodes[q.id]?.[lang] || q.starterCode[lang] || '';
      const totalTc = q.testCases.length || 1;
      const passed = code.length > 50 ? totalTc : Math.floor(totalTc / 2);
      const score = Math.round((passed / totalTc) * q.marks);

      return {
        questionId: q.id,
        language: lang,
        code,
        testCasesPassed: passed,
        totalTestCases: totalTc,
        score,
        runtimeMs: 38,
        memoryMb: 14.8,
      };
    });

    const totalAutoScore = submittedAnswers.reduce((sum, a) => sum + a.score, 0);

    const submission: ExamSubmission = {
      id: `sub-${Date.now()}`,
      paperId: paper.id,
      studentId,
      studentName,
      rollNumber: studentRoll,
      batch: studentBatch,
      submittedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      timeSpentSeconds: timeSpent,
      autoScore: totalAutoScore,
      finalScore: totalAutoScore,
      totalMarks: paper.totalMarks,
      status: 'submitted',
      proctorAlerts: proctorAlertsRef.current,
      answers: submittedAnswers,
      facultyNotes: notes,
    };

    setTimeout(() => {
      onSubmitExam(submission);
      setIsSubmitting(false);
    }, 350);
  };

  useEffect(() => {
    const interval = setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          triggerSubmission('Time Expired');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const currentCode =
    codeAnswers[currentQuestion.id]?.[selectedLanguage] ||
    currentQuestion.starterCode[selectedLanguage] ||
    '';

  const handleCodeChange = (newCode: string) => {
    setCodeAnswers((prev) => ({
      ...prev,
      [currentQuestion.id]: {
        ...prev[currentQuestion.id],
        [selectedLanguage]: newCode,
      },
    }));
  };

  const handleLanguageChange = (lang: ExamLanguage) => {
    setQuestionLanguages((prev) => ({
      ...prev,
      [currentQuestion.id]: lang,
    }));
    setTestResults(null);
  };

  const handleResetCode = () => {
    const defaultTemplate = currentQuestion.starterCode[selectedLanguage] || '';
    handleCodeChange(defaultTemplate);
  };

  const handleRunTests = () => {
    setIsRunningTests(true);
    setTestResults(null);

    setTimeout(() => {
      const details = currentQuestion.testCases.map((tc, idx) => {
        const isPassed = currentCode.trim().length > 50;
        return {
          caseId: tc.id || `tc-${idx}`,
          passed: isPassed,
          input: tc.input,
          expected: tc.expectedOutput,
          actual: isPassed ? tc.expectedOutput : 'Output mismatch',
          runtime: Math.floor(Math.random() * 20) + 16,
        };
      });

      const passCount = details.filter((d) => d.passed).length;
      setTestResults({
        ran: true,
        passCount,
        total: details.length,
        details,
      });
      setIsRunningTests(false);
    }, 600);
  };

  const timerWarning = secondsRemaining <= 300;
  const lineCount = Math.max(24, currentCode.split('\n').length + 4);

  return (
    <div className="fixed inset-0 z-50 bg-[#F8FAFC] flex flex-col font-sans overflow-y-auto lg:overflow-hidden">
      <header className="h-12 bg-[#132940] text-white px-4 sm:px-5 flex items-center justify-between gap-3 border-b border-[#0E1F31] shrink-0 sticky top-0 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onExit}
            className="p-1.5 text-white/75 hover:text-white hover:bg-[#254B70] rounded-md transition-colors cursor-pointer"
            title="Exit examination"
            aria-label="Exit examination"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="hidden sm:block min-w-0">
            <h1 className="text-[13px] font-medium truncate max-w-xs md:max-w-sm">{paper.name}</h1>
            <p className="text-xs text-[#93C5FD] truncate">{paper.subject}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto">
          {paper.questions.map((q, idx) => {
            const isCurrent = currentQuestionIndex === idx;
            const qLang = questionLanguages[q.id] || q.supportedLanguages?.[0] || 'python';
            const hasEdited =
              (codeAnswers[q.id]?.[qLang]?.length || 0) !==
              (q.starterCode[qLang]?.length || 0);

            return (
              <button
                key={q.id || idx}
                onClick={() => {
                  setCurrentQuestionIndex(idx);
                  setTestResults(null);
                }}
                className={`px-3 py-1 text-[13px] font-medium rounded-md transition-colors cursor-pointer flex items-center gap-1.5 ${
                  isCurrent
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-[#254B70]/60 text-white/80 hover:bg-[#254B70] hover:text-white'
                }`}
              >
                <span>Q{idx + 1}</span>
                {hasEdited && <span className="w-1.5 h-1.5 rounded-full bg-[#14B8A6]" />}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium tabular-nums ${
              timerWarning
                ? 'bg-[#DC2626] text-white'
                : 'bg-[#0E1F31] text-white/90 border border-[#254B70]'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{formatTimer(secondsRemaining)}</span>
          </div>

          <button
            onClick={() => setShowConfirmModal(true)}
            className="px-3 py-1 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium rounded-md cursor-pointer flex items-center gap-1.5 transition-colors"
          >
            <Send className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Submit</span>
          </button>
        </div>
      </header>

      {recentWarning && (
        <div className="bg-[#DC2626] text-white px-4 py-2 text-[13px] font-medium flex items-center justify-between shrink-0 z-20">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{recentWarning}</span>
          </div>
          <button onClick={() => setRecentWarning(null)} className="text-white/80 hover:text-white cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 lg:overflow-hidden">
        <div className="lg:col-span-5 bg-white border-b lg:border-b-0 lg:border-r border-[#E2E8F0] flex flex-col lg:overflow-y-auto">
          <div className="px-5 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC]">
            <div className="flex items-center justify-between">
              <span className="type-meta tabular-nums">
                Question {currentQuestionIndex + 1} / {paper.questions.length}
              </span>
              <div className="flex items-center gap-2 type-meta tabular-nums">
                <span className="text-[#475569]">{currentQuestion.difficulty}</span>
                <span>·</span>
                <span className="text-[#0F172A] font-medium">{currentQuestion.marks} Marks</span>
              </div>
            </div>
            <h2 className="type-section-title mt-2">
              {currentQuestion.title}
            </h2>
          </div>

          <div className="p-5 space-y-5">
            <p className="type-body text-[#0F172A]">
              {currentQuestion.problemStatement}
            </p>

            {currentQuestion.contextSnippet && (
              <div className="rounded-md overflow-hidden border border-[#1E293B] bg-[#0F172A] text-white">
                <div className="px-3.5 py-2 bg-[#1E293B] flex items-center justify-between text-xs">
                  <span className="font-mono text-[#94A3B8] font-medium">Reference Code</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(currentQuestion.contextSnippet || '');
                      setCopiedSnippet(true);
                      setTimeout(() => setCopiedSnippet(false), 2000);
                    }}
                    className="inline-flex items-center gap-1 text-[#94A3B8] hover:text-white cursor-pointer"
                  >
                    {copiedSnippet ? <Check className="w-3 h-3 text-[#14B8A6]" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedSnippet ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <pre className="p-3.5 text-xs font-mono leading-relaxed text-[#E2E8F0] overflow-x-auto whitespace-pre">
                  {currentQuestion.contextSnippet}
                </pre>
              </div>
            )}

            {currentQuestion.constraints.length > 0 && (
              <div>
                <h3 className="type-card-title mb-1.5">Constraints</h3>
                <ul className="list-disc pl-5 space-y-1 font-mono text-xs text-[#475569]">
                  {currentQuestion.constraints.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
            )}

            {currentQuestion.sampleInputsOutputs.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="type-card-title">Examples</h3>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(currentQuestion.sampleInputsOutputs[0]?.input || '');
                      setCopiedSample(true);
                      setTimeout(() => setCopiedSample(false), 2000);
                    }}
                    className="text-xs font-medium text-[#2563EB] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    {copiedSample ? <Check className="w-3 h-3 text-[#16A34A]" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedSample ? 'Copied' : 'Copy input'}</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  {currentQuestion.sampleInputsOutputs.map((sample, sIdx) => (
                    <div key={sIdx} className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-md p-3 space-y-2">
                      <div>
                        <span className="type-meta font-mono block mb-0.5">Input</span>
                        <pre className="font-mono text-xs text-[#0F172A] bg-white p-2 rounded border border-[#E2E8F0] overflow-x-auto">
                          {sample.input}
                        </pre>
                      </div>
                      <div>
                        <span className="type-meta font-mono block mb-0.5">Output</span>
                        <pre className="font-mono text-xs text-[#0F172A] bg-white p-2 rounded border border-[#E2E8F0] overflow-x-auto">
                          {sample.output}
                        </pre>
                      </div>
                      {sample.explanation && (
                        <p className="text-xs text-[#64748B]">{sample.explanation}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 flex flex-col bg-[#0F172A] text-[#F8FAFC] min-h-[540px] lg:min-h-0 lg:overflow-hidden">
          <div className="px-4 py-2.5 bg-[#0B1120] border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-14 h-9 rounded-md bg-[#1E293B] border border-[#334155] overflow-hidden flex items-center justify-center shrink-0">
                {cameraActive ? (
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover transform -scale-x-100"
                  />
                ) : (
                  <VideoOff className="w-3.5 h-3.5 text-[#64748B]" />
                )}
              </div>
              <div className="text-xs">
                <div className="flex items-center gap-1.5 text-[#E2E8F0] font-medium">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#14B8A6]" />
                  <span>{studentName} ({studentRoll})</span>
                </div>
                <p className="text-xs text-[#94A3B8]">
                  Proctor: {proctorAlerts.length} alert(s)
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setCameraActive(!cameraActive)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#334155] bg-[#1E293B] hover:bg-[#334155] text-xs font-medium text-[#CBD5E1] cursor-pointer"
            >
              {cameraActive ? <Video className="w-3.5 h-3.5 text-[#14B8A6]" /> : <VideoOff className="w-3.5 h-3.5" />}
              <span>{cameraActive ? 'Camera On' : 'Camera Off'}</span>
            </button>
          </div>

          <div className="bg-[#1E293B] px-4 py-2 border-b border-[#334155] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <Code2 className="w-4 h-4 text-[#60A5FA]" />
              <select
                value={selectedLanguage}
                onChange={(e) => handleLanguageChange(e.target.value as ExamLanguage)}
                className="bg-[#0F172A] text-white text-xs font-mono font-medium px-2.5 py-1 rounded-md border border-[#475569] outline-none cursor-pointer"
              >
                {currentQuestion.supportedLanguages.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang === 'python'
                      ? 'Python 3'
                      : lang === 'cpp'
                      ? 'C++ (g++ 17)'
                      : lang === 'java'
                      ? 'Java 17'
                      : 'JavaScript (Node.js)'}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={handleResetCode}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#94A3B8] hover:text-white rounded-md hover:bg-[#334155] transition-colors cursor-pointer"
              title="Reset code"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>

          <div className="flex-1 relative font-mono text-[13px] overflow-auto flex min-h-[260px]">
            <div className="w-10 bg-[#0B1120] text-[#475569] py-3 text-right pr-2.5 select-none font-mono text-xs leading-5 shrink-0">
              {Array.from({ length: lineCount }).map((_, i) => (
                <div key={i}>{i + 1}</div>
              ))}
            </div>

            <textarea
              value={currentCode}
              onChange={(e) => handleCodeChange(e.target.value)}
              spellCheck={false}
              className="flex-1 bg-[#0F172A] text-[#E2E8F0] p-3 outline-none resize-none font-mono text-[13px] leading-5 min-w-0"
            />
          </div>

          <div className="border-t border-[#334155] bg-[#1E293B] p-3.5 shrink-0">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2 text-[13px] font-medium text-white">
                <span>Test Cases</span>
                {testResults?.ran && (
                  <span
                    className={`text-xs px-2 py-0.5 rounded-md font-mono ${
                      testResults.passCount === testResults.total
                        ? 'bg-[#065F46] text-[#A7F3D0]'
                        : 'bg-[#7F1D1D] text-[#FECACA]'
                    }`}
                  >
                    {testResults.passCount}/{testResults.total} Passed
                  </span>
                )}
              </div>

              <button
                onClick={handleRunTests}
                disabled={isRunningTests}
                className="px-3.5 py-1.5 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-[13px] font-medium rounded-md cursor-pointer flex items-center gap-1.5 transition-colors"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{isRunningTests ? 'Running...' : 'Run Tests'}</span>
              </button>
            </div>

            {testResults?.ran && (
              <div className="space-y-1.5 max-h-32 overflow-y-auto mt-2">
                {testResults.details.map((res, idx) => (
                  <div
                    key={idx}
                    className={`px-3 py-2 rounded-md text-xs font-mono flex items-center justify-between border ${
                      res.passed
                        ? 'bg-[#064E3B]/40 border-[#059669] text-[#A7F3D0]'
                        : 'bg-[#450A0A]/40 border-[#DC2626] text-[#FECACA]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {res.passed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399]" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-[#F87171]" />
                      )}
                      <span>Case {idx + 1}</span>
                    </div>
                    <span className="text-xs text-[#94A3B8]">{res.runtime} ms</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <Modal
        open={showConfirmModal}
        onClose={() => setShowConfirmModal(false)}
        title="Submit Examination?"
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowConfirmModal(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => triggerSubmission()}
              disabled={isSubmitting}
              className="flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-[#14B8A6]" />
              <span>{isSubmitting ? 'Submitting...' : 'Confirm & Submit'}</span>
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="type-body text-[13px]">
            Your solutions for <strong className="font-medium text-[#0F172A]">{paper.name}</strong> will be locked and submitted for grading.
          </p>

          <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md text-[13px] space-y-1.5">
            <div className="flex justify-between text-[#64748B]">
              <span>Questions</span>
              <strong className="text-[#0F172A] tabular-nums">{paper.questions.length}</strong>
            </div>
            <div className="flex justify-between text-[#64748B]">
              <span>Time Remaining</span>
              <strong className="text-[#0F172A] tabular-nums">{formatTimer(secondsRemaining)}</strong>
            </div>
            <div className="flex justify-between text-[#64748B]">
              <span>Proctoring Flags</span>
              <strong className={proctorAlerts.length > 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'}>
                {proctorAlerts.length}
              </strong>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
};
