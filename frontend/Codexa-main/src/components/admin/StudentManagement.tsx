import React, { useState, useMemo } from 'react';
import { ArrowUpDown, Eye, Users } from 'lucide-react';
import { Student, Batch, AdminPage } from '../../types';
import { StatusBadge } from '../common/StatusBadge';
import { PageHeader } from '../common/PageHeader';
import { EmptyState } from '../common/EmptyState';
import { Button } from '../common/Button';
import { SearchInput, Select } from '../common/FormControls';
import {
  TableContainer,
  TableWrapper,
  TableHead,
  TableBody,
  TableRow,
  TableTh,
  TableTd,
  PaginationBar,
} from '../common/DataTable';

interface StudentManagementProps {
  students: Student[];
  batches: Batch[];
  onSelectStudent: (student: Student) => void;
  onNavigate: (page: AdminPage) => void;
}

export const StudentManagement: React.FC<StudentManagementProps> = ({
  students,
  batches,
  onSelectStudent,
  onNavigate,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [batchFilter, setBatchFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'score' | 'name' | 'sessions'>('score');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const filteredStudents = useMemo(
    () =>
      students
        .filter((s) => {
          const matchSearch =
            s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
            s.rollNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
            s.email.toLowerCase().includes(searchTerm.toLowerCase());
          const matchDept = deptFilter === 'all' || s.department === deptFilter;
          const matchBatch = batchFilter === 'all' || s.batch === batchFilter;
          const matchStatus = statusFilter === 'all' || s.readinessStatus === statusFilter;
          return matchSearch && matchDept && matchBatch && matchStatus;
        })
        .sort((a, b) => {
          if (sortBy === 'score') return b.codeUnderstandingScore - a.codeUnderstandingScore;
          if (sortBy === 'sessions') return b.completedSessions - a.completedSessions;
          return a.name.localeCompare(b.name);
        }),
    [students, searchTerm, deptFilter, batchFilter, statusFilter, sortBy]
  );

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedStudents = filteredStudents.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="space-y-3.5">
      <PageHeader title="Students" />

      <div className="flex flex-col md:flex-row gap-2">
        <SearchInput
          containerClassName="flex-1"
          value={searchTerm}
          onChange={(e) => {
            setSearchTerm(e.target.value);
            setPage(1);
          }}
          placeholder="Search name, roll number, or email..."
        />

        <Select
          value={deptFilter}
          onChange={(e) => {
            setDeptFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">All Departments</option>
          <option value="Computer Science">Computer Science</option>
          <option value="Information Technology">Information Technology</option>
          <option value="Electronics & Comm">Electronics &amp; Comm</option>
        </Select>

        <Select
          value={batchFilter}
          onChange={(e) => {
            setBatchFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">All Batches</option>
          {batches.map((b) => (
            <option key={b.id} value={b.name}>
              {b.name}
            </option>
          ))}
        </Select>

        <Select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">All Statuses</option>
          <option value="Ready">Ready</option>
          <option value="Marginal">Marginal</option>
          <option value="Needs Practice">Needs Practice</option>
        </Select>

        <div className="inline-flex items-center gap-1.5 h-8 px-2.5 bg-white border border-[#CBD5E1] rounded-md text-[13px] text-[#64748B]">
          <ArrowUpDown className="w-3.5 h-3.5 text-[#475569]" />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="bg-transparent text-[13px] text-[#0F172A] font-medium focus:outline-none cursor-pointer"
          >
            <option value="score">Score</option>
            <option value="sessions">Sessions</option>
            <option value="name">Name</option>
          </select>
        </div>
      </div>

      {filteredStudents.length > 0 ? (
        <TableContainer>
          <TableWrapper>
            <TableHead>
              <tr>
                <TableTh>Candidate</TableTh>
                <TableTh>Roll No.</TableTh>
                <TableTh>Department</TableTh>
                <TableTh>Batch</TableTh>
                <TableTh className="text-center">Sessions</TableTh>
                <TableTh className="text-right">Code</TableTh>
                <TableTh className="text-right">Delivery</TableTh>
                <TableTh>Readiness</TableTh>
                <TableTh className="text-right">Action</TableTh>
              </tr>
            </TableHead>
            <TableBody>
              {paginatedStudents.map((student) => (
                <TableRow key={student.id}>
                  <TableTd className="font-medium text-[#0F172A]">{student.name}</TableTd>
                  <TableTd className="text-xs text-[#475569] tabular-nums">{student.rollNumber}</TableTd>
                  <TableTd className="text-[#475569]">{student.department}</TableTd>
                  <TableTd className="text-xs text-[#475569]">{student.batch}</TableTd>
                  <TableTd className="text-center text-[#0F172A] tabular-nums">
                    {student.completedSessions}
                  </TableTd>
                  <TableTd className="text-right text-[#0F172A] tabular-nums">
                    {student.codeUnderstandingScore}%
                  </TableTd>
                  <TableTd className="text-right text-[#0F172A] tabular-nums">
                    {student.speakingDeliveryScore}%
                  </TableTd>
                  <TableTd>
                    <StatusBadge status={student.readinessStatus} />
                  </TableTd>
                  <TableTd className="text-right">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        onSelectStudent(student);
                        onNavigate('student-detail');
                      }}
                    >
                      <Eye className="w-3.5 h-3.5 text-[#475569]" />
                      <span>Inspect</span>
                    </Button>
                  </TableTd>
                </TableRow>
              ))}
            </TableBody>
          </TableWrapper>
          <PaginationBar
            page={safePage}
            totalPages={totalPages}
            totalItems={filteredStudents.length}
            onPageChange={setPage}
          />
        </TableContainer>
      ) : (
        <EmptyState icon={<Users className="w-4 h-4" />} title="No candidates found" />
      )}
    </div>
  );
};
