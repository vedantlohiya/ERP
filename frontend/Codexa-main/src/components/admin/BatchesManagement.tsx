import React, { useState } from 'react';
import { Layers } from 'lucide-react';
import { Batch } from '../../types';
import { PageHeader } from '../common/PageHeader';
import { EmptyState } from '../common/EmptyState';
import { SearchInput, Select } from '../common/FormControls';
import {
  TableContainer,
  TableWrapper,
  TableHead,
  TableBody,
  TableRow,
  TableTh,
  TableTd,
} from '../common/DataTable';

interface BatchesManagementProps {
  batches: Batch[];
}

export const BatchesManagement: React.FC<BatchesManagementProps> = ({ batches }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');

  const filteredBatches = batches.filter((b) => {
    const matchSearch =
      b.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      b.department.toLowerCase().includes(searchTerm.toLowerCase());
    const matchDept = deptFilter === 'all' || b.department === deptFilter;
    return matchSearch && matchDept;
  });

  return (
    <div className="space-y-3.5">
      <PageHeader
        title="Batches"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              containerClassName="w-48"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search batch..."
            />

            <Select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              aria-label="Filter department"
            >
              <option value="all">All Departments</option>
              <option value="Computer Science">Computer Science</option>
              <option value="Information Technology">Information Technology</option>
              <option value="Electronics & Comm">Electronics &amp; Comm</option>
            </Select>
          </div>
        }
      />

      {filteredBatches.length === 0 ? (
        <EmptyState icon={<Layers className="w-4 h-4" />} title="No batches found" />
      ) : (
        <TableContainer>
          <TableWrapper>
            <TableHead>
              <tr>
                <TableTh>Batch</TableTh>
                <TableTh>Department</TableTh>
                <TableTh className="text-right">Students</TableTh>
                <TableTh className="text-right">Vivas</TableTh>
                <TableTh className="text-right">Needs Practice</TableTh>
                <TableTh className="text-right">Readiness</TableTh>
                <TableTh className="w-36">Progress</TableTh>
              </tr>
            </TableHead>
            <TableBody>
              {filteredBatches.map((batch) => {
                const completionPct = Math.min(
                  100,
                  Math.round((batch.completedAssessments / (batch.totalStudents * 3)) * 100)
                );
                return (
                  <TableRow key={batch.id}>
                    <TableTd className="font-medium text-[#0F172A]">{batch.name}</TableTd>
                    <TableTd className="text-[#475569]">{batch.department}</TableTd>
                    <TableTd className="text-right tabular-nums text-[#0F172A]">
                      {batch.totalStudents}
                    </TableTd>
                    <TableTd className="text-right tabular-nums text-[#475569]">
                      {batch.completedAssessments}
                    </TableTd>
                    <TableTd className="text-right tabular-nums text-[#0F172A]">
                      {batch.needsPracticeCount}
                    </TableTd>
                    <TableTd className="text-right tabular-nums font-medium text-[#0F172A]">
                      {batch.averageReadiness}%
                    </TableTd>
                    <TableTd>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 bg-[#E2E8F0] h-1.5 rounded-full overflow-hidden">
                          <div
                            className="bg-[#183653] h-full rounded-full"
                            style={{ width: `${completionPct}%` }}
                          />
                        </div>
                        <span className="type-meta tabular-nums w-8 text-right">
                          {completionPct}%
                        </span>
                      </div>
                    </TableTd>
                  </TableRow>
                );
              })}
            </TableBody>
          </TableWrapper>
        </TableContainer>
      )}
    </div>
  );
};
