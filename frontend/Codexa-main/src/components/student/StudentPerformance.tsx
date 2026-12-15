import React, { useState, useMemo } from 'react';
import { Trophy, Crown, Medal, Calendar, ListOrdered } from 'lucide-react';
import { Student, StudentPage } from '../../types';
import { PageHeader } from '../common/PageHeader';
import { StatusBadge } from '../common/StatusBadge';
import { EmptyState } from '../common/EmptyState';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { Select } from '../common/FormControls';
import { SegmentedTabs } from '../common/SegmentedTabs';
import {
  TableContainer,
  TableWrapper,
  TableHead,
  TableBody,
  TableRow,
  TableTh,
  TableTd,
} from '../common/DataTable';

interface StudentPerformanceProps {
  student: Student;
  leaderboardRows?: any[];
  onNavigate: (page: StudentPage) => void;
}

interface RosterEntry {
  rank: number;
  rollNumber: string;
  batch: string;
  assessment: string;
  timeTaken: string;
  totalMarks: number;
  marksObtained: number;
  percentage: number;
  standing: 'Distinction' | 'Passed' | 'Absent';
}

const fullRoster: RosterEntry[] = [
  {
    rank: 1,
    rollNumber: '2026CS108',
    batch: '2026 CS-A',
    assessment: 'College-Wide Aptitude & Core Computing Assessment',
    timeTaken: '28m 40s',
    totalMarks: 50,
    marksObtained: 48,
    percentage: 96,
    standing: 'Distinction',
  },
  {
    rank: 2,
    rollNumber: '2026CS104',
    batch: '2026 CS-A',
    assessment: 'College-Wide Aptitude & Core Computing Assessment',
    timeTaken: '31m 15s',
    totalMarks: 50,
    marksObtained: 46,
    percentage: 92,
    standing: 'Distinction',
  },
  {
    rank: 3,
    rollNumber: '2026CS102',
    batch: '2026 CS-A',
    assessment: 'College-Wide Aptitude & Core Computing Assessment',
    timeTaken: '33m 02s',
    totalMarks: 50,
    marksObtained: 43,
    percentage: 86,
    standing: 'Distinction',
  },
  {
    rank: 4,
    rollNumber: '2026CS122',
    batch: '2026 CS-B',
    assessment: 'College-Wide Aptitude & Core Computing Assessment',
    timeTaken: '35m 45s',
    totalMarks: 50,
    marksObtained: 38,
    percentage: 76,
    standing: 'Passed',
  },
  {
    rank: 5,
    rollNumber: '2026CS110',
    batch: '2026 CS-A',
    assessment: 'College-Wide Aptitude & Core Computing Assessment',
    timeTaken: '37m 10s',
    totalMarks: 50,
    marksObtained: 35,
    percentage: 70,
    standing: 'Passed',
  },
  {
    rank: 6,
    rollNumber: '2026IT244',
    batch: '2026 IT-A',
    assessment: 'TCS Ninja Technical Round',
    timeTaken: '34m 20s',
    totalMarks: 50,
    marksObtained: 44,
    percentage: 88,
    standing: 'Distinction',
  },
  {
    rank: 7,
    rollNumber: '2026CS104',
    batch: '2026 CS-A',
    assessment: 'TCS Ninja Technical Round',
    timeTaken: '36m 05s',
    totalMarks: 50,
    marksObtained: 42,
    percentage: 84,
    standing: 'Distinction',
  },
  {
    rank: 8,
    rollNumber: '2026CS114',
    batch: '2026 CS-A',
    assessment: 'College-Wide Aptitude & Core Computing Assessment',
    timeTaken: '39m 50s',
    totalMarks: 50,
    marksObtained: 27,
    percentage: 54,
    standing: 'Passed',
  },
  {
    rank: 9,
    rollNumber: '2026IT215',
    batch: '2026 IT-A',
    assessment: 'TCS Ninja Technical Round',
    timeTaken: '—',
    totalMarks: 50,
    marksObtained: 0,
    percentage: 0,
    standing: 'Absent',
  },
];

const assessmentSummaries = [
  {
    title: 'College-Wide Aptitude & Core Computing Assessment',
    date: 'Oct 24, 2026',
    participants: 6,
    average: '79%',
    yourRank: '#2',
  },
  {
    title: 'TCS Ninja Technical Round',
    date: 'Oct 18, 2026',
    participants: 3,
    average: '57%',
    yourRank: '#2',
  },
];

export const StudentPerformance: React.FC<StudentPerformanceProps> = ({ student, leaderboardRows }) => {
  const [activeTab, setActiveTab] = useState<'rankings' | 'tests'>('rankings');
  const [selectedAssessment, setSelectedAssessment] = useState(
    'College-Wide Aptitude & Core Computing Assessment'
  );
  const [selectedBatch, setSelectedBatch] = useState('all');

  const filteredRoster = useMemo(() => {
    if (
      Array.isArray(leaderboardRows) &&
      leaderboardRows.length > 0 &&
      selectedAssessment === 'College-Wide Aptitude & Core Computing Assessment'
    ) {
      return leaderboardRows
        .filter((entry) => selectedBatch === 'all' || entry.batch === selectedBatch)
        .map((entry, idx) => ({
          rank: entry.rank ?? idx + 1,
          rollNumber: entry.name || entry.studentId,
          batch: entry.batch || '2026 CS-A',
          assessment: selectedAssessment,
          timeTaken: `${entry.completedSessions ?? 0} sessions`,
          totalMarks: 100,
          marksObtained: entry.score ?? 0,
          percentage: entry.score ?? 0,
          standing: (entry.score >= 78 ? 'Distinction' : 'Passed') as 'Distinction' | 'Passed' | 'Absent',
          isCurrentUser: Boolean(entry.isCurrentUser || entry.studentId === student.id),
        }));
    }
    return fullRoster
      .filter((entry) => {
        const matchAssessment = entry.assessment === selectedAssessment;
        const matchBatch = selectedBatch === 'all' || entry.batch === selectedBatch;
        return matchAssessment && matchBatch;
      })
      .sort((a, b) => b.marksObtained - a.marksObtained)
      .map((entry, idx) => ({
        ...entry,
        rank: idx + 1,
        isCurrentUser: entry.rollNumber === student.rollNumber,
      }));
  }, [leaderboardRows, selectedAssessment, selectedBatch, student.id, student.rollNumber]);

  const topThree = filteredRoster.slice(0, 3);

  return (
    <div className="space-y-3.5">
      <PageHeader
        title="Leaderboard"
        actions={
          <SegmentedTabs
            value={activeTab}
            onChange={setActiveTab}
            options={[
              { id: 'rankings', label: 'Rankings', icon: <ListOrdered className="w-3.5 h-3.5" /> },
              { id: 'tests', label: 'Assessments', icon: <Calendar className="w-3.5 h-3.5" /> },
            ]}
          />
        }
      />

      {activeTab === 'tests' ? (
        <TableContainer>
          <TableWrapper>
            <TableHead>
              <tr>
                <TableTh>Assessment</TableTh>
                <TableTh>Date</TableTh>
                <TableTh className="text-right">Cohort</TableTh>
                <TableTh className="text-right">Average</TableTh>
                <TableTh className="text-right">Standing</TableTh>
                <TableTh className="text-right">Action</TableTh>
              </tr>
            </TableHead>
            <TableBody>
              {assessmentSummaries.map((item) => (
                <TableRow key={item.title}>
                  <TableTd className="font-medium text-[#0F172A]">{item.title}</TableTd>
                  <TableTd className="text-xs text-[#64748B] tabular-nums">{item.date}</TableTd>
                  <TableTd className="text-right tabular-nums">{item.participants}</TableTd>
                  <TableTd className="text-right tabular-nums">{item.average}</TableTd>
                  <TableTd className="text-right font-semibold text-[#0F172A] tabular-nums">
                    {item.yourRank}
                  </TableTd>
                  <TableTd className="text-right">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setSelectedAssessment(item.title);
                        setActiveTab('rankings');
                      }}
                    >
                      Rankings
                    </Button>
                  </TableTd>
                </TableRow>
              ))}
            </TableBody>
          </TableWrapper>
        </TableContainer>
      ) : (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <Select
              value={selectedAssessment}
              onChange={(e) => setSelectedAssessment(e.target.value)}
            >
              <option value="College-Wide Aptitude & Core Computing Assessment">
                College-Wide Aptitude &amp; Core Computing Assessment
              </option>
              <option value="TCS Ninja Technical Round">TCS Ninja Technical Round</option>
            </Select>

            <Select value={selectedBatch} onChange={(e) => setSelectedBatch(e.target.value)}>
              <option value="all">All Batches</option>
              <option value="2026 CS-A">2026 CS-A</option>
              <option value="2026 CS-B">2026 CS-B</option>
              <option value="2026 IT-A">2026 IT-A</option>
            </Select>
          </div>

          {filteredRoster.length === 0 ? (
            <EmptyState icon={<Trophy className="w-4 h-4" />} title="No leaderboard entries" />
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {topThree.map((entry) => (
                  <Card
                    key={`${entry.rollNumber}-${entry.rank}`}
                    padding="sm"
                    className={`flex items-center justify-between gap-3 ${
                      entry.rank === 1
                        ? 'border-t-2 border-t-[#D97706] border-[#EAB308]/50 bg-[#FEFCE8]/30'
                        : entry.isCurrentUser
                        ? 'border-[#2563EB]'
                        : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {entry.rank === 1 ? (
                          <>
                            <Crown className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                            <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-[#B45309] border border-amber-200 shrink-0">
                              #1
                            </span>
                          </>
                        ) : (
                          <Medal className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                        )}
                        <h2 className="type-card-title truncate">
                          {entry.isCurrentUser ? `${student.name} (You)` : `Rank #${entry.rank}`}
                        </h2>
                      </div>
                      <p className="type-meta tabular-nums mt-0.5">
                        {entry.batch} · {entry.timeTaken}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-sm font-semibold text-[#0F172A] tabular-nums block">
                        {entry.marksObtained}/{entry.totalMarks}
                      </span>
                      <span className="type-meta tabular-nums">{entry.percentage}%</span>
                    </div>
                  </Card>
                ))}
              </div>

              <TableContainer>
                <div className="px-3.5 py-2 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between">
                  <h2 className="type-section-title">Rankings</h2>
                  <span className="type-meta tabular-nums">{filteredRoster.length} entries</span>
                </div>

                <TableWrapper>
                  <TableHead>
                    <tr>
                      <TableTh className="w-14">Rank</TableTh>
                      <TableTh>Participant</TableTh>
                      <TableTh>Batch</TableTh>
                      <TableTh>Time</TableTh>
                      <TableTh className="text-right">Score</TableTh>
                      <TableTh className="text-right">Percent</TableTh>
                      <TableTh>Standing</TableTh>
                    </tr>
                  </TableHead>
                  <TableBody>
                    {filteredRoster.map((row) => (
                      <TableRow key={`${row.rollNumber}-${row.rank}`} highlighted={row.isCurrentUser}>
                        <TableTd className="text-[#475569] tabular-nums">#{row.rank}</TableTd>
                        <TableTd className="font-medium text-[#0F172A]">
                          {row.isCurrentUser ? `${student.name} (${row.rollNumber})` : `Candidate #${row.rank}`}
                        </TableTd>
                        <TableTd className="text-[#64748B] text-xs">{row.batch}</TableTd>
                        <TableTd className="text-[#64748B] tabular-nums">{row.timeTaken}</TableTd>
                        <TableTd className="text-right text-[#0F172A] tabular-nums">
                          {row.marksObtained}/{row.totalMarks}
                        </TableTd>
                        <TableTd className="text-right text-[#0F172A] tabular-nums">
                          {row.percentage}%
                        </TableTd>
                        <TableTd>
                          <StatusBadge
                            status={row.standing}
                            type={
                              row.standing === 'Absent'
                                ? 'needs-practice'
                                : row.standing === 'Distinction'
                                ? 'ready'
                                : 'neutral'
                            }
                          />
                        </TableTd>
                      </TableRow>
                    ))}
                  </TableBody>
                </TableWrapper>
              </TableContainer>
            </>
          )}
        </>
      )}
    </div>
  );
};
