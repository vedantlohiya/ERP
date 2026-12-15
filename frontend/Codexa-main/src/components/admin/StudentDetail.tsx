import React, { useState, useEffect } from 'react';
import { ArrowLeft, FileText, Save, MessageSquare, FileCheck2 } from 'lucide-react';
import { Student, AssignedPdfDocument, Assessment } from '../../types';
import { StatusBadge } from '../common/StatusBadge';
import { EmptyState } from '../common/EmptyState';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { Textarea } from '../common/FormControls';
import {
  TableContainer,
  TableWrapper,
  TableHead,
  TableBody,
  TableRow,
  TableTh,
  TableTd,
} from '../common/DataTable';

interface StudentDetailProps {
  student: Student;
  documents: AssignedPdfDocument[];
  assessments: Assessment[];
  onBack: () => void;
  onSaveFacultyNotes: (studentId: string, notes: string) => void;
  showToast: (title: string, message?: string) => void;
}

export const StudentDetail: React.FC<StudentDetailProps> = ({
  student,
  documents,
  assessments,
  onBack,
  onSaveFacultyNotes,
  showToast,
}) => {
  const studentAssessments = assessments.filter((a) => a.studentId === student.id);
  const existingNotes = studentAssessments.find((a) => a.facultyNotes)?.facultyNotes || '';

  const [facultyNotes, setFacultyNotes] = useState(existingNotes);

  useEffect(() => {
    setFacultyNotes(existingNotes);
  }, [student.id, existingNotes]);

  const handleSaveNotes = () => {
    onSaveFacultyNotes(student.id, facultyNotes);
    showToast('Notes Saved', `Updated notes for ${student.name}.`);
  };

  const assignedDocs = documents.filter(
    (doc) =>
      doc.assignedStudentIds?.includes(student.id) ||
      doc.assignedBatches?.includes(student.batch) ||
      doc.assignedBatches?.includes('all')
  );

  return (
    <div className="space-y-3.5">
      <div>
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#0F172A] mb-1.5 cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Students</span>
        </button>

        <Card padding="sm" className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded bg-[#F1F5F9] border border-[#E2E8F0] text-[#0F172A] flex items-center justify-center font-medium text-xs shrink-0">
              {student.name
                .split(' ')
                .map((n) => n[0])
                .join('')}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="type-page-title">{student.name}</h1>
                <StatusBadge status={student.readinessStatus} />
              </div>
              <p className="type-meta mt-0.5 tabular-nums">
                {student.rollNumber} · {student.email} · {student.department} ({student.batch})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0 bg-[#F8FAFC] px-3 py-1.5 rounded-md border border-[#E2E8F0]">
            <div className="text-center">
              <span className="type-meta block">Technical</span>
              <span className="text-sm font-semibold text-[#0F172A] tabular-nums">
                {student.codeUnderstandingScore}%
              </span>
            </div>
            <div className="w-px h-6 bg-[#E2E8F0]" />
            <div className="text-center">
              <span className="type-meta block">Delivery</span>
              <span className="text-sm font-semibold text-[#0F172A] tabular-nums">
                {student.speakingDeliveryScore}%
              </span>
            </div>
            <div className="w-px h-6 bg-[#E2E8F0]" />
            <div className="text-center">
              <span className="type-meta block">Sessions</span>
              <span className="text-sm font-semibold text-[#0F172A] tabular-nums">
                {student.completedSessions}
              </span>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        <Card padding="sm">
          <div className="flex items-center justify-between pb-2 border-b border-[#E2E8F0]">
            <div className="flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-[#475569]" />
              <h2 className="type-section-title">Assigned Interview PDFs</h2>
            </div>
            <span className="type-meta tabular-nums">{assignedDocs.length}</span>
          </div>

          <div className="mt-2 divide-y divide-[#E2E8F0]">
            {assignedDocs.length === 0 ? (
              <p className="type-body text-[#64748B] py-2">
                No syllabus PDFs assigned to {student.batch}.
              </p>
            ) : (
              assignedDocs.map((doc) => (
                <div key={doc.id} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="type-card-title block truncate">{doc.title}</span>
                    <span className="type-meta tabular-nums">{doc.subject} · {doc.pageCount} pages</span>
                  </div>
                  <span className="type-meta tabular-nums shrink-0">
                    {doc.interviewQuestions?.length || 5} Qs
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card padding="sm" className="flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-1.5 pb-2 border-b border-[#E2E8F0]">
              <MessageSquare className="w-3.5 h-3.5 text-[#475569]" />
              <h2 className="type-section-title">Faculty Notes</h2>
            </div>

            <div className="mt-2.5">
              <Textarea
                rows={3}
                value={facultyNotes}
                onChange={(e) => setFacultyNotes(e.target.value)}
                placeholder="Assessment notes..."
              />
            </div>
          </div>

          <div className="mt-2.5 pt-2 border-t border-[#E2E8F0] flex justify-end">
            <Button variant="primary" size="sm" onClick={handleSaveNotes}>
              <Save className="w-3.5 h-3.5" />
              <span>Save Notes</span>
            </Button>
          </div>
        </Card>
      </div>

      <TableContainer>
        <div className="px-3.5 py-2 border-b border-[#E2E8F0] bg-[#F8FAFC]">
          <h2 className="type-section-title">Session History</h2>
        </div>

        {studentAssessments.length === 0 ? (
          <div className="p-4">
            <EmptyState icon={<FileCheck2 className="w-4 h-4" />} title="No sessions recorded" />
          </div>
        ) : (
          <TableWrapper>
            <TableHead>
              <tr>
                <TableTh>Date</TableTh>
                <TableTh>Assessment</TableTh>
                <TableTh>Mode</TableTh>
                <TableTh className="text-right">Technical</TableTh>
                <TableTh className="text-right">Delivery</TableTh>
                <TableTh className="text-right">Score</TableTh>
                <TableTh>Status</TableTh>
              </tr>
            </TableHead>
            <TableBody>
              {studentAssessments.map((asm) => (
                <TableRow key={asm.id}>
                  <TableTd className="text-xs text-[#475569] tabular-nums">{asm.completionDate}</TableTd>
                  <TableTd className="font-medium text-[#0F172A]">{asm.projectTitle}</TableTd>
                  <TableTd className="text-xs text-[#475569]">{asm.type}</TableTd>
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
                </TableRow>
              ))}
            </TableBody>
          </TableWrapper>
        )}
      </TableContainer>
    </div>
  );
};
