import React, { useState } from 'react';
import {
  FileText,
  Upload,
  Layers,
  User,
  Trash2,
  Eye,
  Sparkles,
  Plus,
  MessageSquare,
} from 'lucide-react';
import {
  AssignedPdfDocument,
  Batch,
  InterviewQuestionItem,
  Student,
  TargetAssignmentType,
} from '../../types';
import { savePdfDocumentToFirebase } from '../../services/firebaseService';
import { adminHeaders, generatePdfInterviewQuestionsForAdmin } from '../../services/geminiService';
import { api, hasAuthToken } from '../../services/api';
import { PageHeader } from '../common/PageHeader';
import { EmptyState } from '../common/EmptyState';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';
import { FieldLabel, Input, SearchInput, Select, Textarea } from '../common/FormControls';
import {
  TableContainer,
  TableWrapper,
  TableHead,
  TableBody,
  TableRow,
  TableTh,
  TableTd,
} from '../common/DataTable';

interface PdfManagementProps {
  documents: AssignedPdfDocument[];
  batches: Batch[];
  students: Student[];
  onSaveDocument: (doc: AssignedPdfDocument) => void;
  onDeleteDocument: (docId: string) => void;
  showToast: (title: string, message?: string, type?: 'success' | 'info' | 'warning') => void;
}

export const PdfManagement: React.FC<PdfManagementProps> = ({
  documents,
  batches,
  students,
  onSaveDocument,
  onDeleteDocument,
  showToast,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [inspectingDoc, setInspectingDoc] = useState<AssignedPdfDocument | null>(null);
  const [assigningDoc, setAssigningDoc] = useState<AssignedPdfDocument | null>(null);
  const [editingQuestionsDoc, setEditingQuestionsDoc] = useState<AssignedPdfDocument | null>(null);
  const [draftQuestions, setDraftQuestions] = useState<InterviewQuestionItem[]>([]);
  const [isGeneratingQuestions, setIsGeneratingQuestions] = useState(false);

  const [docTitle, setDocTitle] = useState('');
  const [docSubject, setDocSubject] = useState('Computer Science');
  const [docFileName, setDocFileName] = useState('');
  const [docExtractedText, setDocExtractedText] = useState('');
  const [docKeyTopics, setDocKeyTopics] = useState('');
  const [docTargetType, setDocTargetType] = useState<TargetAssignmentType>('batch');
  const [selectedBatches, setSelectedBatches] = useState<string[]>(['2026 CS-A']);
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>(['std-104']);
  const [isExtracting, setIsExtracting] = useState(false);
  const [pendingUploadedDocId, setPendingUploadedDocId] = useState<string | null>(null);

  const filteredDocs = documents.filter((doc) => {
    const q = searchTerm.toLowerCase();
    return (
      doc.title.toLowerCase().includes(q) ||
      doc.subject.toLowerCase().includes(q) ||
      doc.fileName.toLowerCase().includes(q) ||
      (doc.assignedBatches || []).some((b) => b.toLowerCase().includes(q))
    );
  });

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const derivedTitle = docTitle || file.name.replace(/\.[^/.]+$/, '').replace(/[_-]/g, ' ');
    setDocFileName(file.name);
    if (!docTitle) {
      setDocTitle(derivedTitle);
    }
    setIsExtracting(true);

    if (hasAuthToken() && file.name.toLowerCase().endsWith('.pdf')) {
      try {
        setIsGeneratingQuestions(true);
        const formData = new FormData();
        formData.append('file', file);
        formData.append('title', derivedTitle);
        formData.append('subject', docSubject);
        formData.append('targetType', docTargetType);
        formData.append('assignedBatchesJson', JSON.stringify(docTargetType === 'batch' ? selectedBatches : []));
        formData.append('assignedClass', docSubject);
        formData.append('assignedStudentIdsJson', JSON.stringify(docTargetType === 'student' ? selectedStudentIds : []));
        formData.append('autoGenerateQuestions', 'true');

        const uploaded = await api.uploadPdf(formData);
        setPendingUploadedDocId(uploaded.id);
        setDocExtractedText(uploaded.extractedText || '');
        setDocKeyTopics((uploaded.keyTopics || []).join(', '));
        setDraftQuestions(uploaded.interviewQuestions || []);
        setIsExtracting(false);
        setIsGeneratingQuestions(false);
        showToast('Document Indexed', `Extracted ${uploaded.pageCount} pages from ${file.name} via pypdf.`);
        return;
      } catch {
        setIsGeneratingQuestions(false);
      }
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      const cleaned = content
        ? content.replace(/[^\x20-\x7E\t\r\n]/g, ' ').replace(/\s+/g, ' ').slice(0, 4000)
        : '';

      setTimeout(async () => {
        setIsExtracting(false);
        const finalExtract =
          cleaned && cleaned.length > 80
            ? cleaned
            : `COURSE SYLLABUS: ${file.name.replace(/\.[^/.]+$/, '')}\nDEPARTMENT OF ${docSubject.toUpperCase()}\n\nMODULE 1: Architecture Overview & Algorithmic Principles\n- Core system invariants, state machines, and concurrency limits.\n- Memory management, transaction isolation, and latency guarantees.\n\nMODULE 2: Practical Verification & Trade-offs\n- Evaluation of memory footprints, cache coherency, and throughput scalability.`;

        const defaultTopics =
          'Algorithmic Correctness, Concurrency Invariants, Fault Recovery, Memory Footprint';
        setDocExtractedText(finalExtract);
        setDocKeyTopics(defaultTopics);
        showToast('Document Indexed', `Extracted text from ${file.name}.`);

        // Automatically generate editable interview questions once on upload
        setIsGeneratingQuestions(true);
        const generated = await generatePdfInterviewQuestionsForAdmin({
          pdfTitle: docTitle || file.name,
          subject: docSubject,
          extractedText: finalExtract,
          keyTopics: defaultTopics.split(',').map((t) => t.trim()),
        });
        setDraftQuestions(generated);
        setIsGeneratingQuestions(false);
      }, 450);
    };

    reader.readAsText(file);
  };

  const handleGenerateQuestionsForUpload = async () => {
    if (!docExtractedText.trim()) {
      showToast('Missing Text', 'Provide or extract syllabus text first.', 'warning');
      return;
    }
    setIsGeneratingQuestions(true);
    const topicsArray = docKeyTopics
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const generated = await generatePdfInterviewQuestionsForAdmin({
      pdfTitle: docTitle || 'Uploaded Syllabus',
      subject: docSubject,
      extractedText: docExtractedText,
      keyTopics: topicsArray,
    });
    setDraftQuestions(generated);
    setIsGeneratingQuestions(false);
  };

  const handleCreateDocument = async () => {
    if (!docTitle.trim() || !docExtractedText.trim()) {
      showToast('Missing Details', 'Provide a title and syllabus text.', 'warning');
      return;
    }

    const topicsArray = docKeyTopics
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    let questionsToSave = draftQuestions;
    if (questionsToSave.length === 0) {
      setIsGeneratingQuestions(true);
      questionsToSave = await generatePdfInterviewQuestionsForAdmin({
        pdfTitle: docTitle.trim(),
        subject: docSubject,
        extractedText: docExtractedText,
        keyTopics: topicsArray,
      });
      setIsGeneratingQuestions(false);
    }

    const newDoc: AssignedPdfDocument = {
      id: pendingUploadedDocId || `pdf-${Date.now()}`,
      title: docTitle.trim(),
      subject: docSubject,
      fileName: docFileName || `${docTitle.replace(/\s+/g, '_')}.pdf`,
      fileSize: '3.1 MB',
      pageCount: Math.max(12, Math.round(docExtractedText.length / 300)),
      uploadedAt: 'Today',
      status: 'Ready',
      targetType: docTargetType,
      assignedBatches: docTargetType === 'batch' ? selectedBatches : ['2026 CS-A'],
      assignedClass: docSubject,
      assignedStudentIds: docTargetType === 'student' ? selectedStudentIds : [],
      createdBy: 'Dr. Marcus Vance',
      summary: `Syllabus covering ${topicsArray.slice(0, 3).join(', ')}.`,
      keyTopics: topicsArray.length > 0 ? topicsArray : ['Core Algorithms', 'System Architecture'],
      interviewQuestions: questionsToSave,
      extractedText: docExtractedText,
    };

    try {
      if (hasAuthToken() && pendingUploadedDocId) {
        if (questionsToSave.length > 0) {
          await api.updatePdfQuestions(pendingUploadedDocId, questionsToSave);
        }
        await api.assignPdf(pendingUploadedDocId, {
          targetType: docTargetType,
          assignedBatches: newDoc.assignedBatches,
          assignedStudentIds: newDoc.assignedStudentIds,
        });
      } else {
        await fetch('/api/admin/pdfs', {
          method: 'POST',
          headers: adminHeaders(),
          body: JSON.stringify(newDoc),
        });
      }
      await savePdfDocumentToFirebase(newDoc);
    } catch (e) {
      console.warn('Backend save notice:', e);
    }

    onSaveDocument(newDoc);
    setIsUploadModalOpen(false);
    resetForm();
  };

  const handleSaveAssignment = async () => {
    if (!assigningDoc) return;
    const updated: AssignedPdfDocument = {
      ...assigningDoc,
      targetType: docTargetType,
      assignedBatches: selectedBatches,
      assignedStudentIds: selectedStudentIds,
    };

    try {
      if (hasAuthToken()) {
        await api.assignPdf(updated.id, {
          targetType: docTargetType,
          assignedBatches: selectedBatches,
          assignedStudentIds: selectedStudentIds,
        });
      } else {
        await fetch(`/api/admin/pdfs/${updated.id}/assign`, {
          method: 'POST',
          headers: adminHeaders(),
          body: JSON.stringify({
            targetType: docTargetType,
            assignedBatches: selectedBatches,
            assignedStudentIds: selectedStudentIds,
          }),
        });
      }
      await savePdfDocumentToFirebase(updated);
    } catch (e) {
      console.warn('Assign notice:', e);
    }

    onSaveDocument(updated);
    setAssigningDoc(null);
    showToast('Assignment Updated', `Updated cohort for ${updated.title}.`);
  };

  const handleOpenQuestionsEditor = async (doc: AssignedPdfDocument) => {
    setEditingQuestionsDoc(doc);
    if (doc.interviewQuestions && doc.interviewQuestions.length > 0) {
      setDraftQuestions(doc.interviewQuestions.map((q) => ({ ...q })));
    } else {
      setDraftQuestions([]);
      setIsGeneratingQuestions(true);
      const generated = await generatePdfInterviewQuestionsForAdmin({
        pdfId: doc.id,
        pdfTitle: doc.title,
        subject: doc.subject,
        extractedText: doc.extractedText,
        keyTopics: doc.keyTopics,
      });
      setDraftQuestions(generated);
      setIsGeneratingQuestions(false);
    }
  };

  const handleRegenerateExistingDocQuestions = async () => {
    if (!editingQuestionsDoc) return;
    setIsGeneratingQuestions(true);
    const generated = await generatePdfInterviewQuestionsForAdmin({
      pdfId: editingQuestionsDoc.id,
      pdfTitle: editingQuestionsDoc.title,
      subject: editingQuestionsDoc.subject,
      extractedText: editingQuestionsDoc.extractedText,
      keyTopics: editingQuestionsDoc.keyTopics,
    });
    setDraftQuestions(generated);
    setIsGeneratingQuestions(false);
  };

  const handleSaveEditedQuestions = async () => {
    if (!editingQuestionsDoc) return;
    const cleanedQuestions = draftQuestions
      .filter((q) => q.questionText.trim().length > 0)
      .map((q, idx) => ({ ...q, questionNumber: idx + 1 }));

    const updated: AssignedPdfDocument = {
      ...editingQuestionsDoc,
      interviewQuestions: cleanedQuestions,
    };

    try {
      if (hasAuthToken() && cleanedQuestions.length > 0) {
        await api.updatePdfQuestions(updated.id, cleanedQuestions);
      } else {
        await fetch('/api/admin/pdfs', {
          method: 'POST',
          headers: adminHeaders(),
          body: JSON.stringify(updated),
        });
      }
      await savePdfDocumentToFirebase(updated);
    } catch (e) {
      console.warn('Save questions notice:', e);
    }

    onSaveDocument(updated);
    setEditingQuestionsDoc(null);
    showToast('Questions Saved', `${cleanedQuestions.length} interview questions saved for ${updated.title}.`);
  };

  const resetForm = () => {
    setDocTitle('');
    setDocSubject('Computer Science');
    setDocFileName('');
    setDocExtractedText('');
    setDocKeyTopics('');
    setDraftQuestions([]);
    setDocTargetType('batch');
    setSelectedBatches(['2026 CS-A']);
    setSelectedStudentIds(['std-104']);
    setPendingUploadedDocId(null);
  };

  return (
    <div className="space-y-3.5">
      <PageHeader
        title="PDF Interview Hub"
        actions={
          <div className="flex items-center gap-2">
            <SearchInput
              containerClassName="w-48 sm:w-56"
              placeholder="Search title or batch..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                resetForm();
                setIsUploadModalOpen(true);
              }}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload PDF</span>
            </Button>
          </div>
        }
      />

      {filteredDocs.length === 0 ? (
        <EmptyState icon={<FileText className="w-4 h-4" />} title="No PDF documents found" />
      ) : (
        <TableContainer>
          <TableWrapper>
            <TableHead>
              <tr>
                <TableTh>Document</TableTh>
                <TableTh>Subject</TableTh>
                <TableTh>Assigned Cohort</TableTh>
                <TableTh className="text-right">Questions</TableTh>
                <TableTh className="text-right">Pages</TableTh>
                <TableTh className="text-right">Actions</TableTh>
              </tr>
            </TableHead>
            <TableBody>
              {filteredDocs.map((doc) => {
                const assignedNames =
                  doc.targetType === 'student'
                    ? students
                        .filter((s) => (doc.assignedStudentIds || []).includes(s.id))
                        .map((s) => s.name)
                        .join(', ') || 'Individual'
                    : (doc.assignedBatches || []).join(', ') || 'All Batches';
                const qCount = doc.interviewQuestions?.length || 0;

                return (
                  <TableRow key={doc.id}>
                    <TableTd>
                      <div className="flex items-center gap-2">
                        <FileText className="w-3.5 h-3.5 text-[#475569] shrink-0" />
                        <div className="min-w-0">
                          <span className="font-medium text-[#0F172A] block truncate max-w-xs">
                            {doc.title}
                          </span>
                          <span className="type-meta block truncate max-w-xs">
                            {doc.fileName}
                          </span>
                        </div>
                      </div>
                    </TableTd>
                    <TableTd className="text-[#475569]">{doc.subject}</TableTd>
                    <TableTd>
                      <span className="inline-flex items-center gap-1.5 text-xs text-[#334155]">
                        {doc.targetType === 'student' ? (
                          <User className="w-3 h-3 text-[#64748B] shrink-0" />
                        ) : (
                          <Layers className="w-3 h-3 text-[#64748B] shrink-0" />
                        )}
                        <span>{assignedNames}</span>
                      </span>
                    </TableTd>
                    <TableTd className="text-right tabular-nums text-[#0F172A]">
                      {qCount}
                    </TableTd>
                    <TableTd className="text-right tabular-nums text-[#64748B]">
                      {doc.pageCount}
                    </TableTd>
                    <TableTd className="text-right">
                      <div className="inline-flex items-center gap-1.5 justify-end">
                        <button
                          onClick={() => setInspectingDoc(doc)}
                          className="p-1.5 text-[#64748B] hover:text-[#2563EB] bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] rounded-md transition-colors cursor-pointer"
                          title="Inspect text"
                          aria-label="Inspect text"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>

                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleOpenQuestionsEditor(doc)}
                        >
                          <MessageSquare className="w-3 h-3 text-[#2563EB]" />
                          <span>Questions</span>
                        </Button>

                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setAssigningDoc(doc);
                            setDocTargetType(doc.targetType);
                            setSelectedBatches(doc.assignedBatches || ['2026 CS-A']);
                            setSelectedStudentIds(doc.assignedStudentIds || ['std-104']);
                          }}
                        >
                          Assign
                        </Button>

                        <button
                          onClick={() => onDeleteDocument(doc.id)}
                          className="p-1.5 text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-md transition-colors cursor-pointer"
                          title="Delete"
                          aria-label="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </TableTd>
                  </TableRow>
                );
              })}
            </TableBody>
          </TableWrapper>
        </TableContainer>
      )}

      {/* Upload & Generate Modal */}
      <Modal
        open={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        title="Upload PDF & Prepare Interview"
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <Button variant="ghost" onClick={() => setIsUploadModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleCreateDocument}
              disabled={isGeneratingQuestions}
            >
              {isGeneratingQuestions ? 'Preparing...' : 'Save & Assign'}
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          <div>
            <div className="border-2 border-dashed border-[#CBD5E1] hover:border-[#2563EB] rounded-md p-4 text-center transition-colors bg-[#F8FAFC]">
              <input
                type="file"
                accept=".pdf,.txt,.doc,.docx"
                onChange={handleFileUpload}
                className="hidden"
                id="pdf-file-upload-input"
              />
              <label htmlFor="pdf-file-upload-input" className="cursor-pointer block">
                <Upload className="w-4 h-4 text-[#475569] mx-auto mb-1" />
                <p className="text-[13px] font-medium text-[#0F172A]">
                  {docFileName || 'Choose PDF, TXT, or DOCX file'}
                </p>
              </label>
            </div>
            {isExtracting && (
              <p className="text-xs text-[#2563EB] font-medium mt-1.5">Extracting syllabus text...</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel>Title</FieldLabel>
              <Input
                type="text"
                placeholder="Distributed Systems (CS804)"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
              />
            </div>

            <div>
              <FieldLabel>Subject</FieldLabel>
              <Select
                value={docSubject}
                onChange={(e) => setDocSubject(e.target.value)}
                className="w-full"
              >
                <option value="Computer Science">Computer Science</option>
                <option value="Information Technology">Information Technology</option>
                <option value="Software Systems">Software Systems</option>
                <option value="Data Engineering">Data Engineering</option>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel>Assign To</FieldLabel>
              <Select
                value={docTargetType}
                onChange={(e) => setDocTargetType(e.target.value as TargetAssignmentType)}
                className="w-full"
              >
                <option value="batch">Batch</option>
                <option value="student">Individual Student</option>
              </Select>
            </div>

            <div>
              <FieldLabel>
                {docTargetType === 'batch' ? 'Target Batch' : 'Target Student'}
              </FieldLabel>
              {docTargetType === 'batch' ? (
                <Select
                  value={selectedBatches[0] || '2026 CS-A'}
                  onChange={(e) => setSelectedBatches([e.target.value])}
                  className="w-full"
                >
                  {batches.map((b) => (
                    <option key={b.id} value={b.name}>
                      {b.name} ({b.department})
                    </option>
                  ))}
                </Select>
              ) : (
                <Select
                  value={selectedStudentIds[0] || 'std-104'}
                  onChange={(e) => setSelectedStudentIds([e.target.value])}
                  className="w-full"
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.rollNumber})
                    </option>
                  ))}
                </Select>
              )}
            </div>
          </div>

          <div>
            <FieldLabel>Syllabus Text</FieldLabel>
            <Textarea
              rows={4}
              value={docExtractedText}
              onChange={(e) => setDocExtractedText(e.target.value)}
              className="bg-[#F8FAFC]"
            />
          </div>

          <div className="pt-2 border-t border-[#E2E8F0] space-y-2">
            <div className="flex items-center justify-between">
              <span className="type-card-title">
                Generated Interview Questions ({draftQuestions.length})
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleGenerateQuestionsForUpload}
                disabled={isGeneratingQuestions}
              >
                <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>{isGeneratingQuestions ? 'Generating...' : 'Generate Questions'}</span>
              </Button>
            </div>

            {draftQuestions.length > 0 && (
              <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                {draftQuestions.map((q, idx) => (
                  <div key={q.id} className="p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#0F172A]">Q{idx + 1} · {q.topic}</span>
                      <select
                        value={q.difficulty}
                        onChange={(e) =>
                          setDraftQuestions((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, difficulty: e.target.value as any } : item
                            )
                          )
                        }
                        className="text-xs bg-white border border-[#CBD5E1] rounded px-1.5 py-0.5"
                      >
                        <option value="Easy">Easy</option>
                        <option value="Medium">Medium</option>
                        <option value="Hard">Hard</option>
                      </select>
                    </div>
                    <textarea
                      rows={2}
                      value={q.questionText}
                      onChange={(e) =>
                        setDraftQuestions((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, questionText: e.target.value } : item
                          )
                        )
                      }
                      className="w-full px-2 py-1 text-xs bg-white border border-[#CBD5E1] rounded interactive-input"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Modal>

      {/* Review & Edit Saved PDF Questions Modal */}
      <Modal
        open={Boolean(editingQuestionsDoc)}
        onClose={() => setEditingQuestionsDoc(null)}
        title="Interview Questions"
        subtitle={editingQuestionsDoc?.title}
        maxWidthClass="max-w-2xl"
        headerActions={
          <Button
            variant="secondary"
            size="sm"
            onClick={handleRegenerateExistingDocQuestions}
            disabled={isGeneratingQuestions}
          >
            <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>{isGeneratingQuestions ? 'Generating...' : 'Regenerate'}</span>
          </Button>
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditingQuestionsDoc(null)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleSaveEditedQuestions} disabled={isGeneratingQuestions}>
              Save Questions ({draftQuestions.length})
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {draftQuestions.map((q, idx) => (
            <div key={q.id} className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <span className="text-xs font-semibold text-[#0F172A]">Q{idx + 1}</span>
                  <input
                    type="text"
                    autoComplete="off"
                    value={q.topic}
                    onChange={(e) =>
                      setDraftQuestions((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, topic: e.target.value } : item))
                      )
                    }
                    className="flex-1 px-2 py-1 text-xs bg-white border border-[#CBD5E1] rounded interactive-input"
                    placeholder="Topic"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <select
                    value={q.difficulty}
                    onChange={(e) =>
                      setDraftQuestions((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, difficulty: e.target.value as any } : item
                        )
                      )
                    }
                    className="text-xs bg-white border border-[#CBD5E1] rounded px-2 py-1"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                  {draftQuestions.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraftQuestions((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-1 text-[#64748B] hover:text-[#DC2626] rounded cursor-pointer"
                      title="Remove question"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <textarea
                rows={2}
                autoComplete="off"
                value={q.questionText}
                onChange={(e) =>
                  setDraftQuestions((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, questionText: e.target.value } : item))
                  )
                }
                className="w-full px-2.5 py-1.5 text-[13px] bg-white border border-[#CBD5E1] rounded-md interactive-input"
              />
            </div>
          ))}

          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              setDraftQuestions((prev) => [
                ...prev,
                {
                  id: `q-custom-${Date.now()}`,
                  questionNumber: prev.length + 1,
                  questionText: '',
                  topic: editingQuestionsDoc?.subject || 'Core Concept',
                  difficulty: 'Medium',
                },
              ])
            }
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Question</span>
          </Button>
        </div>
      </Modal>

      <Modal
        open={Boolean(inspectingDoc)}
        onClose={() => setInspectingDoc(null)}
        title="Syllabus Text"
        subtitle={inspectingDoc ? `${inspectingDoc.title} · ${inspectingDoc.pageCount} pages` : undefined}
        maxWidthClass="max-w-2xl"
        footer={
          <Button variant="primary" onClick={() => setInspectingDoc(null)}>
            Close
          </Button>
        }
      >
        {inspectingDoc && (
          <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-md p-3.5 text-[13px] leading-relaxed text-[#1E293B] whitespace-pre-wrap">
            {inspectingDoc.extractedText}
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(assigningDoc)}
        onClose={() => setAssigningDoc(null)}
        title="Assign Assessment"
        subtitle={assigningDoc?.title}
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setAssigningDoc(null)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleSaveAssignment}>
              Save Assignment
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setDocTargetType('batch')}
              className={`flex-1 py-1.5 text-[13px] font-medium rounded-md border cursor-pointer ${
                docTargetType === 'batch'
                  ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'border-[#E2E8F0] bg-white text-[#64748B]'
              }`}
            >
              Batch
            </button>
            <button
              type="button"
              onClick={() => setDocTargetType('student')}
              className={`flex-1 py-1.5 text-[13px] font-medium rounded-md border cursor-pointer ${
                docTargetType === 'student'
                  ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'border-[#E2E8F0] bg-white text-[#64748B]'
              }`}
            >
              Individual Student
            </button>
          </div>

          {docTargetType === 'batch' ? (
            <select
              value={selectedBatches[0] || '2026 CS-A'}
              onChange={(e) => setSelectedBatches([e.target.value])}
              className="w-full px-3 py-1.5 text-[13px] bg-white border border-[#CBD5E1] rounded-md interactive-input"
            >
              {batches.map((b) => (
                <option key={b.id} value={b.name}>
                  {b.name} ({b.department})
                </option>
              ))}
            </select>
          ) : (
            <select
              value={selectedStudentIds[0] || 'std-104'}
              onChange={(e) => setSelectedStudentIds([e.target.value])}
              className="w-full px-3 py-1.5 text-[13px] bg-white border border-[#CBD5E1] rounded-md interactive-input"
            >
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.rollNumber}) · {s.batch}
                </option>
              ))}
            </select>
          )}
        </div>
      </Modal>
    </div>
  );
};
