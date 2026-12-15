import React, { useEffect, useState } from 'react';
import { History, Eye, ArrowUpDown, Play } from 'lucide-react';
import { InterviewResult, StudentPage } from '../../types';
import { api, hasAuthToken } from '../../services/api';
import { PageHeader } from '../common/PageHeader';
import { EmptyState } from '../common/EmptyState';
import { Button } from '../common/Button';
import { Select } from '../common/FormControls';
import {
  TableContainer,
  TableWrapper,
  TableHead,
  TableBody,
  TableRow,
  TableTh,
  TableTd,
} from '../common/DataTable';

interface InterviewHistoryProps {
  history: InterviewResult[];
  onViewResult: (result: InterviewResult) => void;
  onNavigate: (page: StudentPage) => void;
  embedded?: boolean;
}

export const InterviewHistory: React.FC<InterviewHistoryProps> = ({
  history,
  onViewResult,
  onNavigate,
  embedded = false,
}) => {
  const [modeFilter, setModeFilter] = useState<string>('all');
  const [sortDescending, setSortDescending] = useState(true);
  const [backendRecordings, setBackendRecordings] = useState<any[]>([]);
  const [activePlaybackId, setActivePlaybackId] = useState<string | null>(null);

  useEffect(() => {
    if (!hasAuthToken()) return;
    api
      .listRecordings()
      .then((rows) => {
        if (Array.isArray(rows)) setBackendRecordings(rows);
      })
      .catch(() => {});
  }, [history.length]);

  const activePlaybackRec = backendRecordings.find((r) => r.id === activePlaybackId) || null;

  const filteredHistory = history
    .filter((item) => (modeFilter === 'all' ? true : item.mode === modeFilter))
    .sort((a, b) => (sortDescending ? b.overallScore - a.overallScore : a.overallScore - b.overallScore));

  return (
    <div className="space-y-3.5">
      {!embedded && (
        <PageHeader
          title="Interview History"
          actions={
            <div className="flex items-center gap-2">
              <Select
                value={modeFilter}
                onChange={(e) => setModeFilter(e.target.value)}
                aria-label="Filter interview format"
              >
                <option value="all">All Formats ({history.length})</option>
                <option value="standard">Standard</option>
                <option value="trap-hint">Trap Hint</option>
                <option value="break-it">Break It</option>
              </Select>

              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSortDescending(!sortDescending)}
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                <span>{sortDescending ? 'High–Low' : 'Low–High'}</span>
              </Button>

              <Button size="sm" onClick={() => onNavigate('practice')}>New Session</Button>
            </div>
          }
        />
      )}

      {filteredHistory.length > 0 ? (
        <TableContainer>
          <TableWrapper>
            <TableHead>
              <tr>
                <TableTh>Date</TableTh>
                <TableTh>Syllabus</TableTh>
                <TableTh>Mode</TableTh>
                <TableTh className="text-right">Technical</TableTh>
                <TableTh className="text-right">Delivery</TableTh>
                <TableTh className="text-right">Overall</TableTh>
                <TableTh className="text-right">Action</TableTh>
              </tr>
            </TableHead>
            <TableBody>
              {filteredHistory.map((item) => (
                <TableRow key={item.id}>
                  <TableTd className="text-xs text-[#64748B] whitespace-nowrap tabular-nums">
                    {item.date}
                  </TableTd>
                  <TableTd className="font-medium text-[#0F172A] max-w-xs truncate">
                    {item.projectTitle}
                  </TableTd>
                  <TableTd className="text-xs uppercase text-[#475569]">
                    {item.mode.replace('-', ' ')}
                  </TableTd>
                  <TableTd className="text-right text-[#0F172A] tabular-nums">
                    {item.codeUnderstandingScore}%
                  </TableTd>
                  <TableTd className="text-right text-[#0F172A] tabular-nums">
                    {item.speakingDeliveryScore}%
                  </TableTd>
                  <TableTd className="text-right font-semibold text-[#0F172A] tabular-nums">
                    {item.overallScore}/100
                  </TableTd>
                  <TableTd className="text-right">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        onViewResult(item);
                        onNavigate('results');
                      }}
                    >
                      <Eye className="w-3.5 h-3.5 text-[#475569]" />
                      <span>View</span>
                    </Button>
                  </TableTd>
                </TableRow>
              ))}
            </TableBody>
          </TableWrapper>
        </TableContainer>
      ) : (
        <EmptyState icon={<History className="w-4 h-4" />} title="No interview sessions found" />
      )}

      {backendRecordings.length > 0 && (
        <div className="bg-white border border-[#E2E8F0] rounded-md p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
              Saved Session Recordings ({backendRecordings.length})
            </h3>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {backendRecordings.slice(0, 5).map((rec) => (
              <div key={rec.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="font-medium text-[#0F172A] truncate block">{rec.originalFilename}</span>
                  <span className="text-[#64748B] tabular-nums">{rec.durationSeconds}s</span>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setActivePlaybackId(activePlaybackId === rec.id ? null : rec.id)}
                >
                  <Play className="w-3 h-3" />
                  <span>{activePlaybackId === rec.id ? 'Hide' : 'Play'}</span>
                </Button>
              </div>
            ))}
          </div>
          {activePlaybackRec && (
            <video
              controls
              src={api.getRecordingStreamUrl(activePlaybackRec.id)}
              className="w-full max-h-60 rounded border border-[#E2E8F0] bg-[#0F172A]"
            />
          )}
        </div>
      )}
    </div>
  );
};
