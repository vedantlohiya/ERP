import React, { useState } from 'react';
import { User, LogOut, ShieldCheck } from 'lucide-react';
import { AuditLogEntry } from '../../types';
import { PageHeader } from '../common/PageHeader';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { FieldLabel, Input } from '../common/FormControls';
import {
  TableContainer,
  TableWrapper,
  TableHead,
  TableBody,
  TableRow,
  TableTh,
  TableTd,
} from '../common/DataTable';

interface AdminSettingsProps {
  auditLogs?: AuditLogEntry[];
  onLogout: () => void;
  showToast: (title: string, message?: string) => void;
}

export const AdminSettings: React.FC<AdminSettingsProps> = ({
  auditLogs = [],
  onLogout,
  showToast,
}) => {
  const [adminName, setAdminName] = useState('Dr. Marcus Vance');
  const [adminEmail, setAdminEmail] = useState('marcus.vance@apex-tech.edu');
  const [institution, setInstitution] = useState('Apex Institute of Technology');
  const [campusCode] = useState('AIT-PUNE-2026');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    showToast('Settings Saved', 'Profile updated.');
  };

  return (
    <div className="space-y-3.5 max-w-3xl">
      <PageHeader title="Settings" />

      <Card padding="sm">
        <h2 className="type-section-title pb-2 border-b border-[#E2E8F0] flex items-center gap-1.5">
          <User className="w-3.5 h-3.5 text-[#475569]" />
          <span>Profile</span>
        </h2>

        <form autoComplete="off" onSubmit={handleSave} className="mt-3 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel>Officer Name</FieldLabel>
              <Input type="text" value={adminName} onChange={(e) => setAdminName(e.target.value)} />
            </div>

            <div>
              <FieldLabel>Email</FieldLabel>
              <Input type="email" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} />
            </div>

            <div>
              <FieldLabel>Institution</FieldLabel>
              <Input type="text" value={institution} onChange={(e) => setInstitution(e.target.value)} />
            </div>

            <div>
              <FieldLabel>Campus Code</FieldLabel>
              <Input type="text" disabled value={campusCode} />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <Button type="submit" variant="primary" size="sm">
              Save Changes
            </Button>
          </div>
        </form>
      </Card>

      <TableContainer>
        <div className="px-3.5 py-2 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between">
          <h2 className="type-section-title flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#475569]" />
            <span>Audit Log</span>
          </h2>
          <span className="type-meta tabular-nums">{auditLogs.length} events</span>
        </div>

        {auditLogs.length === 0 ? (
          <p className="p-3.5 type-body text-[#64748B]">No events recorded in this session.</p>
        ) : (
          <TableWrapper>
            <TableHead>
              <tr>
                <TableTh>Action</TableTh>
                <TableTh>Target</TableTh>
                <TableTh>Actor</TableTh>
                <TableTh>Details</TableTh>
              </tr>
            </TableHead>
            <TableBody>
              {auditLogs.slice(0, 8).map((entry) => (
                <TableRow key={entry.id}>
                  <TableTd className="text-xs font-medium text-[#0F172A]">{entry.action}</TableTd>
                  <TableTd className="font-medium text-[#0F172A]">{entry.target}</TableTd>
                  <TableTd className="text-[#475569]">{entry.actorName}</TableTd>
                  <TableTd className="text-[#64748B] truncate max-w-xs">{entry.details}</TableTd>
                </TableRow>
              ))}
            </TableBody>
          </TableWrapper>
        )}
      </TableContainer>

      <Card padding="sm" className="flex items-center justify-between">
        <span className="type-card-title">Session</span>
        <Button variant="danger" size="sm" onClick={onLogout}>
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign out</span>
        </Button>
      </Card>
    </div>
  );
};
