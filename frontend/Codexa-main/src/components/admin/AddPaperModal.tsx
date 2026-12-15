import React, { useState } from 'react';
import {
  X,
  Upload,
  FileText,
  Plus,
  Trash2,
  CheckCircle2,
  Calendar,
  Code2,
  Sparkles,
  Eye,
} from 'lucide-react';
import { ExamPaper, ExamQuestion, ExamLanguage } from '../../types';
import { PaperPreviewModal } from './PaperPreviewModal';
import { Button } from '../common/Button';
import { adminHeaders } from '../../services/geminiService';

interface AddPaperModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSavePaper: (paper: ExamPaper) => void;
  existingPaper?: ExamPaper | null;
  availableBatches: string[];
}

export const AddPaperModal: React.FC<AddPaperModalProps> = ({
  isOpen,
  onClose,
  onSavePaper,
  existingPaper,
  availableBatches,
}) => {
  const [tab, setTab] = useState<'manual' | 'pdf'>(existingPaper ? 'manual' : 'pdf');
  const [isParsingPdf, setIsParsingPdf] = useState(false);
  const [pdfFileName, setPdfFileName] = useState(existingPaper?.pdfSourceFileName || '');
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isDraftingAi, setIsDraftingAi] = useState(false);

  const handleDraftWithAi = async () => {
    setIsDraftingAi(true);
    try {
      const res = await fetch('/api/admin/papers/generate-questions', {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify({
          subject: subject || 'Computer Science',
          topic: name || 'Algorithms & Concurrency',
          count: 1,
          marksEach: 25,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.questions) && data.questions[0]) {
          const d = data.questions[0];
          const drafted: ExamQuestion = {
            id: `q-draft-${Date.now()}`,
            title: d.title || 'Draft Algorithmic Problem',
            marks: Number(d.marks) || 25,
            difficulty: d.difficulty === 'Easy' || d.difficulty === 'Hard' ? d.difficulty : 'Medium',
            problemStatement: d.problemStatement || 'Problem statement draft — verify before publishing.',
            constraints: Array.isArray(d.constraints) ? d.constraints : ['1 <= N <= 10^5'],
            sampleInputsOutputs: Array.isArray(d.sampleInputsOutputs) && d.sampleInputsOutputs.length > 0
              ? d.sampleInputsOutputs
              : [{ input: 'n = 5', output: '5' }],
            testCases: [
              {
                id: `tc-draft-${Date.now()}`,
                input: d.sampleInputsOutputs?.[0]?.input || 'sample',
                expectedOutput: d.sampleInputsOutputs?.[0]?.output || 'expected',
                isHidden: false,
                marks: Number(d.marks) || 25,
              },
            ],
            supportedLanguages: ['python', 'cpp', 'java', 'javascript'],
            starterCode: {
              python: 'def solve():\n    pass\n',
              cpp: '#include <iostream>\nusing namespace std;\nint main() { return 0; }\n',
              java: 'class Solution {\n  public static void main(String[] args) {}\n}\n',
              javascript: 'function solve() {}\n',
            },
          };
          setQuestions((prev) => [...prev, drafted]);
          setActiveQuestionIndex(questions.length);
        }
      }
    } catch {}
    setIsDraftingAi(false);
  };

  const [name, setName] = useState(existingPaper?.name || '');
  const [subject, setSubject] = useState(existingPaper?.subject || '');
  const [assignedBatches, setAssignedBatches] = useState<string[]>(
    existingPaper?.assignedBatches || ['2026 CS-A']
  );
  const [durationMinutes, setDurationMinutes] = useState(existingPaper?.durationMinutes || 60);
  const [examDate, setExamDate] = useState(existingPaper?.examDate || 'Oct 30, 2026');
  const [startTime, setStartTime] = useState(existingPaper?.startTime || '10:00 AM');
  const [endTime, setEndTime] = useState(existingPaper?.endTime || '11:00 AM');
  const [instructions] = useState<string[]>(
    existingPaper?.instructions || [
      'Proctoring is active: Fullscreen mode, webcam validation, and window focus tracking are enforced.',
      'You may write and run solutions in C++, Java, Python 3, or JavaScript.',
      'Partial marks are awarded based on automated test cases passed.',
      'Submissions are final once submitted or when the examination timer reaches 00:00.',
    ]
  );

  const [questions, setQuestions] = useState<ExamQuestion[]>(
    existingPaper?.questions || [
      {
        id: `q-${Date.now()}-1`,
        title: 'Two Sum with Frequency Inversion',
        marks: 25,
        difficulty: 'Medium',
        problemStatement:
          'Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target. Optimize for O(N) runtime and handle duplicate values safely.',
        constraints: [
          '2 <= nums.length <= 10^4',
          '-10^9 <= nums[i] <= 10^9',
          '-10^9 <= target <= 10^9',
          'Exactly one valid answer exists.',
        ],
        sampleInputsOutputs: [
          {
            input: 'nums = [2,7,11,15], target = 9',
            output: '[0, 1]',
            explanation: 'nums[0] + nums[1] == 9, return [0, 1].',
          },
        ],
        testCases: [
          {
            id: 'tc-1',
            input: 'nums = [2,7,11,15], target = 9',
            expectedOutput: '[0, 1]',
            isHidden: false,
            marks: 10,
            explanation: 'Basic positive pair',
          },
          {
            id: 'tc-2',
            input: 'nums = [3,3], target = 6',
            expectedOutput: '[0, 1]',
            isHidden: true,
            marks: 15,
            explanation: 'Duplicate numbers check',
          },
        ],
        supportedLanguages: ['python', 'cpp', 'java', 'javascript'],
        starterCode: {
          python: 'def twoSum(nums: list[int], target: int) -> list[int]:\n    return []\n',
          cpp: '#include <vector>\nusing namespace std;\n\nclass Solution {\npublic:\n    vector<int> twoSum(vector<int>& nums, int target) {\n        return {};\n    }\n};',
          java: 'class Solution {\n    public int[] twoSum(int[] nums, int target) {\n        return new int[0];\n    }\n}',
          javascript: 'function twoSum(nums, target) {\n    return [];\n}',
        },
      },
    ]
  );

  const [activeQuestionIndex, setActiveQuestionIndex] = useState(0);

  if (!isOpen) return null;

  const totalCalculatedMarks = questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);

  const handleSimulatePdfUpload = (presetName: string) => {
    setIsParsingPdf(true);
    setPdfFileName(presetName);
    setValidationError(null);

    setTimeout(() => {
      setName('Semester VII Data Structures & Advanced Graph Algorithms Examination');
      setSubject('Data Structures & Algorithms (CS701)');
      setAssignedBatches(['2026 CS-A', '2026 CS-B']);
      setDurationMinutes(60);
      setExamDate('Oct 30, 2026');
      setStartTime('10:00 AM');
      setEndTime('11:00 AM');

      setQuestions([
        {
          id: 'q-ext-1',
          title: 'Shortest Path in Directed Acyclic Graph with Topological Sort',
          marks: 25,
          difficulty: 'Medium',
          problemStatement:
            'Given a Directed Acyclic Graph (DAG) with N vertices and M weighted edges, find the shortest path from a given source vertex S to all other vertices in O(V + E) time.',
          constraints: ['1 <= V <= 10^4', '0 <= E <= 5 * 10^4', '-100 <= weight <= 100'],
          sampleInputsOutputs: [
            {
              input: 'V = 6, E = 7, S = 0, edges = [[0,1,2], [0,4,1], [1,2,3], [4,2,2], [4,5,4], [2,3,6], [5,3,1]]',
              output: '[0, 2, 3, 6, 1, 5]',
              explanation: 'Shortest distances from vertex 0.',
            },
          ],
          testCases: [
            { id: 'tc-dag-1', input: 'V=6, E=7, S=0', expectedOutput: '[0, 2, 3, 6, 1, 5]', isHidden: false, marks: 10 },
            { id: 'tc-dag-2', input: 'V=4, E=2, Disconnected', expectedOutput: '[0, -1, 4, -1]', isHidden: true, marks: 15 },
          ],
          supportedLanguages: ['python', 'cpp', 'java', 'javascript'],
          starterCode: {
            python: 'def shortestPathDAG(V: int, edges: list[list[int]], src: int) -> list[int]:\n    return [-1] * V\n',
            cpp: '#include <vector>\nusing namespace std;\nvector<int> shortestPathDAG(int V, vector<vector<int>>& edges, int src) { return vector<int>(V, -1); }',
            java: 'class Solution {\n    public int[] shortestPathDAG(int V, int[][] edges, int src) {\n        return new int[V];\n    }\n}',
            javascript: 'function shortestPathDAG(V, edges, src) {\n    return new Array(V).fill(-1);\n}',
          },
        },
        {
          id: 'q-ext-2',
          title: 'Minimum Cost Network Connectivity (MST)',
          marks: 25,
          difficulty: 'Hard',
          problemStatement:
            'Given N servers and weighted bidirectional fiber edges, determine the minimum total cost to connect all servers, or return -1 if impossible.',
          constraints: ['1 <= N <= 1000', '1 <= edges.length <= 10^4', '1 <= cost <= 10^6'],
          sampleInputsOutputs: [
            {
              input: 'N = 4, edges = [[0,1,1], [1,2,2], [2,3,3], [0,3,4], [1,3,5]]',
              output: '6',
              explanation: 'Optimal MST sum is 1 + 2 + 3 = 6.',
            },
          ],
          testCases: [
            { id: 'tc-mst-1', input: 'N = 4, 5 edges', expectedOutput: '6', isHidden: false, marks: 10 },
            { id: 'tc-mst-2', input: 'N = 5, isolated', expectedOutput: '-1', isHidden: true, marks: 15 },
          ],
          supportedLanguages: ['python', 'cpp', 'java', 'javascript'],
          starterCode: {
            python: 'def minNetworkCost(N: int, edges: list[list[int]]) -> int:\n    return 0\n',
            cpp: '#include <vector>\nusing namespace std;\nint minNetworkCost(int N, vector<vector<int>>& edges) { return 0; }',
            java: 'class Solution {\n    public int minNetworkCost(int N, int[][] edges) {\n        return 0;\n    }\n}',
            javascript: 'function minNetworkCost(N, edges) {\n    return 0;\n}',
          },
        },
      ]);
      setIsParsingPdf(false);
      setTab('manual');
    }, 900);
  };

  const handleAddQuestion = () => {
    const newQ: ExamQuestion = {
      id: `q-${Date.now()}`,
      title: `Question ${questions.length + 1}`,
      marks: 20,
      difficulty: 'Medium',
      problemStatement: '',
      constraints: ['1 <= N <= 10^5'],
      sampleInputsOutputs: [{ input: 'sample_input', output: 'sample_output' }],
      testCases: [
        { id: `tc-${Date.now()}-1`, input: 'sample_input', expectedOutput: 'sample_output', isHidden: false, marks: 10 },
        { id: `tc-${Date.now()}-2`, input: 'edge_input', expectedOutput: 'edge_output', isHidden: true, marks: 10 },
      ],
      supportedLanguages: ['python', 'cpp', 'java', 'javascript'],
      starterCode: {
        python: 'def solve():\n    pass\n',
        cpp: '#include <iostream>\nusing namespace std;\nint main() {\n    return 0;\n}',
        java: 'class Solution {\n    public void solve() {}\n}',
        javascript: 'function solve() {}\n',
      },
    };
    setQuestions((prev) => [...prev, newQ]);
    setActiveQuestionIndex(questions.length);
  };

  const handleRemoveQuestion = (idx: number) => {
    if (questions.length <= 1) return;
    const nextQ = questions.filter((_, i) => i !== idx);
    setQuestions(nextQ);
    setActiveQuestionIndex(Math.max(0, idx - 1));
  };

  const handleSave = (status: 'draft' | 'scheduled' | 'published') => {
    if (!name.trim()) {
      setValidationError('Enter an examination name.');
      return;
    }
    if (!subject.trim()) {
      setValidationError('Enter a subject name.');
      return;
    }
    if (assignedBatches.length === 0) {
      setValidationError('Select at least one batch.');
      return;
    }
    if (questions.length === 0) {
      setValidationError('Include at least one question.');
      return;
    }
    setValidationError(null);

    const newPaper: ExamPaper = {
      id: existingPaper?.id || `paper-${Date.now()}`,
      name,
      subject,
      batch: assignedBatches[0],
      assignedBatches,
      totalMarks: totalCalculatedMarks,
      durationMinutes,
      examDate,
      startTime,
      endTime,
      status,
      questions,
      createdDate: existingPaper?.createdDate || 'Oct 29, 2026',
      createdBy: existingPaper?.createdBy || 'Dr. Marcus Vance',
      pdfSourceFileName: pdfFileName || undefined,
      resultsReleased: existingPaper?.resultsReleased || false,
      instructions,
    };

    onSavePaper(newPaper);
    onClose();
  };

  const currentQ = questions[activeQuestionIndex] || questions[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="fixed inset-0 bg-black/50" onClick={onClose} />

      <div className="relative bg-white rounded-md shadow-md border border-[#E2E8F0] w-full max-w-4xl max-h-[90vh] flex flex-col z-10 overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <Code2 className="w-4 h-4 text-[#183653]" />
            <h2 className="type-section-title">
              {existingPaper ? 'Edit Coding Paper' : 'New Coding Paper'}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowPreviewModal(true)}
            >
              <Eye className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>Preview</span>
            </Button>
            <button
              onClick={onClose}
              className="p-1 text-[#64748B] hover:text-[#0F172A] rounded cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex border-b border-[#E2E8F0] px-4 bg-white shrink-0">
          <button
            onClick={() => setTab('pdf')}
            className={`py-2 px-3 text-xs font-medium border-b-2 flex items-center gap-1.5 transition-colors cursor-pointer ${
              tab === 'pdf'
                ? 'border-[#2563EB] text-[#0F172A]'
                : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            <Upload className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>Import PDF</span>
          </button>
          <button
            onClick={() => setTab('manual')}
            className={`py-2 px-3 text-xs font-medium border-b-2 flex items-center gap-1.5 transition-colors cursor-pointer ${
              tab === 'manual'
                ? 'border-[#2563EB] text-[#0F172A]'
                : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            <FileText className="w-3.5 h-3.5 text-[#0D9488]" />
            <span>Questions ({questions.length})</span>
          </button>
        </div>

        <div className="p-3.5 sm:p-4 overflow-y-auto space-y-3.5 flex-1">
          {validationError && (
            <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] rounded-md text-[13px] font-medium">
              {validationError}
            </div>
          )}

          {tab === 'pdf' && (
            <div className="space-y-4">
              <div className="border-2 border-dashed border-[#CBD5E1] hover:border-[#2563EB] bg-[#F8FAFC] rounded-md p-7 text-center transition-colors">
                <Upload className="w-7 h-7 text-[#2563EB] mx-auto mb-3" />

                {isParsingPdf ? (
                  <p className="text-[13px] font-medium text-[#183653]">Parsing PDF...</p>
                ) : (
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <Button
                      variant="primary"
                      onClick={() => handleSimulatePdfUpload('CS701_Algorithms_Midterm_Paper_2026.pdf')}
                      className="inline-flex items-center gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#93C5FD]" />
                      <span>Load CS701 Sample</span>
                    </Button>
                    <label className="px-4 py-2 bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] text-[#0F172A] text-[13px] font-medium rounded-md cursor-pointer inline-flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-[#64748B]" />
                      <span>Choose PDF</span>
                      <input
                        type="file"
                        accept=".pdf"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleSimulatePdfUpload(file.name);
                        }}
                      />
                    </label>
                  </div>
                )}
              </div>

              {pdfFileName && (
                <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-md p-3.5 flex items-center justify-between text-[13px]">
                  <div className="flex items-center gap-2.5">
                    <FileText className="w-4 h-4 text-[#2563EB]" />
                    <span className="font-medium text-[#0F172A]">{pdfFileName}</span>
                  </div>
                  <button
                    onClick={() => setTab('manual')}
                    className="font-medium text-[#2563EB] hover:underline cursor-pointer"
                  >
                    Edit questions &rarr;
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="bg-white border border-[#E2E8F0] rounded-md p-5 space-y-4">
            <h3 className="type-card-title flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#2563EB]" />
              <span>Schedule &amp; Batches</span>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1.5">
                  Examination Name *
                </label>
                <input
                  type="text"
                  autoComplete="off"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-[13px] border border-[#CBD5E1] rounded-md interactive-input"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1.5">
                  Subject *
                </label>
                <input
                  type="text"
                  autoComplete="off"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full px-3 py-2 text-[13px] border border-[#CBD5E1] rounded-md interactive-input"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1.5">
                  Batches *
                </label>
                <div className="flex flex-wrap gap-2 pt-1">
                  {availableBatches.map((batch) => {
                    const isSelected = assignedBatches.includes(batch);
                    return (
                      <button
                        key={batch}
                        type="button"
                        onClick={() => {
                          if (isSelected) {
                            if (assignedBatches.length > 1) {
                              setAssignedBatches(assignedBatches.filter((b) => b !== batch));
                            }
                          } else {
                            setAssignedBatches([...assignedBatches, batch]);
                          }
                        }}
                        className={`px-2.5 py-1 text-xs rounded-md border font-medium transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#183653] text-white border-[#183653]'
                            : 'bg-[#F8FAFC] text-[#64748B] border-[#CBD5E1]'
                        }`}
                      >
                        {isSelected ? '✓ ' : '+ '}
                        {batch}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-medium text-[#0F172A] mb-1.5">
                    Duration (m)
                  </label>
                  <input
                    type="number"
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    min={15}
                    max={240}
                    className="w-full px-2.5 py-2 text-[13px] border border-[#CBD5E1] rounded-md interactive-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0F172A] mb-1.5">
                    Date
                  </label>
                  <input
                    type="text"
                    value={examDate}
                    onChange={(e) => setExamDate(e.target.value)}
                    className="w-full px-2.5 py-2 text-[13px] border border-[#CBD5E1] rounded-md interactive-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0F172A] mb-1.5">
                    Window
                  </label>
                  <input
                    type="text"
                    value={`${startTime} - ${endTime}`}
                    onChange={(e) => {
                      const parts = e.target.value.split('-');
                      if (parts[0]) setStartTime(parts[0].trim());
                      if (parts[1]) setEndTime(parts[1].trim());
                    }}
                    className="w-full px-2.5 py-2 text-[13px] border border-[#CBD5E1] rounded-md interactive-input"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-md p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div className="flex items-center gap-1.5 overflow-x-auto max-w-[70%]">
                {questions.map((q, idx) => (
                  <button
                    key={q.id || idx}
                    onClick={() => setActiveQuestionIndex(idx)}
                    className={`px-3 py-1.5 text-[13px] font-medium rounded-md transition-colors shrink-0 cursor-pointer ${
                      activeQuestionIndex === idx
                        ? 'bg-[#183653] text-white'
                        : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                    }`}
                  >
                    Q{idx + 1} ({q.marks}M)
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDraftWithAi}
                  disabled={isDraftingAi}
                  className="px-3 py-1.5 bg-[#F8FAFC] text-[#0F172A] hover:bg-[#EFF6FF] border border-[#CBD5E1] text-[13px] font-medium rounded-md inline-flex items-center gap-1 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>{isDraftingAi ? 'Drafting...' : 'AI Draft Question'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleAddQuestion}
                  className="px-3 py-1.5 bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] text-[13px] font-medium rounded-md inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Question</span>
                </button>
                {questions.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveQuestion(activeQuestionIndex)}
                    className="p-1.5 text-[#DC2626] hover:bg-[#FEF2F2] rounded-md cursor-pointer"
                    title="Delete question"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {currentQ && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[#0F172A] mb-1.5">
                      Question Title *
                    </label>
                    <input
                      type="text"
                      autoComplete="off"
                      value={currentQ.title}
                      onChange={(e) => {
                        const updated = [...questions];
                        updated[activeQuestionIndex].title = e.target.value;
                        setQuestions(updated);
                      }}
                      className="w-full px-3 py-2 text-[13px] border border-[#CBD5E1] rounded-md interactive-input"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-[#0F172A] mb-1.5">
                        Marks
                      </label>
                      <input
                        type="number"
                        value={currentQ.marks}
                        onChange={(e) => {
                          const updated = [...questions];
                          updated[activeQuestionIndex].marks = Number(e.target.value);
                          setQuestions(updated);
                        }}
                        className="w-full px-3 py-2 text-[13px] border border-[#CBD5E1] rounded-md interactive-input"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#0F172A] mb-1.5">
                        Difficulty
                      </label>
                      <select
                        value={currentQ.difficulty}
                        onChange={(e) => {
                          const updated = [...questions];
                          updated[activeQuestionIndex].difficulty = e.target.value as any;
                          setQuestions(updated);
                        }}
                        className="w-full px-2 py-2 text-[13px] border border-[#CBD5E1] rounded-md bg-white interactive-input"
                      >
                        <option value="Easy">Easy</option>
                        <option value="Medium">Medium</option>
                        <option value="Hard">Hard</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#0F172A] mb-1.5">
                    Problem Statement
                  </label>
                  <textarea
                    rows={3}
                    value={currentQ.problemStatement}
                    onChange={(e) => {
                      const updated = [...questions];
                      updated[activeQuestionIndex].problemStatement = e.target.value;
                      setQuestions(updated);
                    }}
                    className="w-full px-3 py-2 text-[13px] border border-[#CBD5E1] rounded-md interactive-input"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#0F172A] mb-1.5">
                      Constraints (one per line)
                    </label>
                    <textarea
                      rows={3}
                      value={currentQ.constraints.join('\n')}
                      onChange={(e) => {
                        const updated = [...questions];
                        updated[activeQuestionIndex].constraints = e.target.value
                          .split('\n')
                          .filter((c) => c.trim().length > 0);
                        setQuestions(updated);
                      }}
                      className="w-full px-3 py-2 text-[13px] border border-[#CBD5E1] rounded-md interactive-input font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#0F172A] mb-1.5">
                      Languages
                    </label>
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      {(['python', 'cpp', 'java', 'javascript'] as ExamLanguage[]).map((lang) => {
                        const isSupported = currentQ.supportedLanguages.includes(lang);
                        return (
                          <label
                            key={lang}
                            className={`flex items-center gap-2 px-3 py-2 text-xs rounded-md border cursor-pointer ${
                              isSupported ? 'bg-[#EFF6FF] border-[#2563EB]' : 'border-[#CBD5E1] bg-white'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isSupported}
                              onChange={(e) => {
                                const updated = [...questions];
                                const currentLangs = updated[activeQuestionIndex].supportedLanguages;
                                if (e.target.checked) {
                                  updated[activeQuestionIndex].supportedLanguages = [...currentLangs, lang];
                                } else if (currentLangs.length > 1) {
                                  updated[activeQuestionIndex].supportedLanguages = currentLangs.filter((l) => l !== lang);
                                }
                                setQuestions(updated);
                              }}
                              className="accent-[#183653]"
                            />
                            <span className="font-mono uppercase font-medium">{lang}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="border border-[#E2E8F0] rounded-md p-4 bg-[#F8FAFC] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="type-card-title">
                      Test Cases ({currentQ.testCases.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const updated = [...questions];
                        updated[activeQuestionIndex].testCases.push({
                          id: `tc-${Date.now()}`,
                          input: 'input',
                          expectedOutput: 'output',
                          isHidden: false,
                          marks: 5,
                        });
                        setQuestions(updated);
                      }}
                      className="text-[13px] font-medium text-[#2563EB] hover:underline cursor-pointer"
                    >
                      + Add Test Case
                    </button>
                  </div>

                  <div className="space-y-2">
                    {currentQ.testCases.map((tc, tcIdx) => (
                      <div
                        key={tc.id || tcIdx}
                        className="bg-white p-2.5 rounded-md border border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                      >
                        <div className="sm:col-span-4">
                          <span className="type-meta block">Input</span>
                          <input
                            type="text"
                            value={tc.input}
                            onChange={(e) => {
                              const updated = [...questions];
                              updated[activeQuestionIndex].testCases[tcIdx].input = e.target.value;
                              setQuestions(updated);
                            }}
                            className="w-full px-2 py-1 font-mono text-xs border border-[#CBD5E1] rounded"
                          />
                        </div>
                        <div className="sm:col-span-4">
                          <span className="type-meta block">Output</span>
                          <input
                            type="text"
                            value={tc.expectedOutput}
                            onChange={(e) => {
                              const updated = [...questions];
                              updated[activeQuestionIndex].testCases[tcIdx].expectedOutput = e.target.value;
                              setQuestions(updated);
                            }}
                            className="w-full px-2 py-1 font-mono text-xs border border-[#CBD5E1] rounded"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <span className="type-meta block">Marks</span>
                          <input
                            type="number"
                            value={tc.marks}
                            onChange={(e) => {
                              const updated = [...questions];
                              updated[activeQuestionIndex].testCases[tcIdx].marks = Number(e.target.value);
                              setQuestions(updated);
                            }}
                            className="w-full px-2 py-1 text-xs border border-[#CBD5E1] rounded"
                          />
                        </div>
                        <div className="sm:col-span-2 flex items-center justify-between pt-2 sm:pt-0">
                          <label className="flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={tc.isHidden}
                              onChange={(e) => {
                                const updated = [...questions];
                                updated[activeQuestionIndex].testCases[tcIdx].isHidden = e.target.checked;
                                setQuestions(updated);
                              }}
                              className="accent-[#183653]"
                            />
                            <span className="type-meta">Hidden</span>
                          </label>
                          {currentQ.testCases.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                const updated = [...questions];
                                updated[activeQuestionIndex].testCases = updated[
                                  activeQuestionIndex
                                ].testCases.filter((_, i) => i !== tcIdx);
                                setQuestions(updated);
                              }}
                              className="text-[#DC2626] p-1 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="px-4 py-2.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="type-meta tabular-nums">
            <strong className="text-[#0F172A]">{totalCalculatedMarks} marks</strong> · {assignedBatches.join(', ')} · {durationMinutes}m
          </div>

          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => handleSave('draft')}>
              Save Draft
            </Button>
            <Button variant="secondary" size="sm" onClick={() => handleSave('scheduled')}>
              Schedule
            </Button>
            <Button variant="primary" size="sm" onClick={() => handleSave('published')}>
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Publish</span>
            </Button>
          </div>
        </div>
      </div>

      <PaperPreviewModal
        paper={
          showPreviewModal
            ? {
                name,
                subject,
                durationMinutes,
                totalMarks: totalCalculatedMarks,
                questions,
              }
            : null
        }
        onClose={() => setShowPreviewModal(false)}
      />
    </div>
  );
};
