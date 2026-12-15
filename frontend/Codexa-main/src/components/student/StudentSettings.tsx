import React, { useState } from 'react';
import { User, LogOut } from 'lucide-react';
import { Student } from '../../types';
import { PageHeader } from '../common/PageHeader';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { FieldLabel, Input, Select } from '../common/FormControls';

interface StudentSettingsProps {
  student: Student;
  onUpdateStudent: (updated: Partial<Student>) => void;
  onLogout: () => void;
  showToast: (title: string, message?: string) => void;
}

export const StudentSettings: React.FC<StudentSettingsProps> = ({
  student,
  onUpdateStudent,
  onLogout,
  showToast,
}) => {
  const [name, setName] = useState(student.name);
  const [email, setEmail] = useState(student.email);
  const [preferredPace, setPreferredPace] = useState('Standard (130-150 WPM)');
  const [feedbackVerbosity, setFeedbackVerbosity] = useState('Comprehensive Viva Evaluation');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateStudent({ name, email });
    showToast('Settings Saved', 'Profile updated.');
  };

  return (
    <div className="space-y-3.5 max-w-3xl">
      <PageHeader title="Settings" />

      <Card padding="sm">
        <h2 className="type-section-title pb-2 border-b border-[#E2E8F0] flex items-center gap-1.5">
          <User className="w-3.5 h-3.5 text-[#2563EB]" />
          <span>Profile</span>
        </h2>

        <form autoComplete="off" onSubmit={handleSave} className="mt-3 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel>Full Name</FieldLabel>
              <Input type="text" value={name} onChange={(e) => setName(e.target.value)} />
            </div>

            <div>
              <FieldLabel>Email</FieldLabel>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>

            <div>
              <FieldLabel>Roll Number</FieldLabel>
              <Input type="text" disabled value={student.rollNumber} />
            </div>

            <div>
              <FieldLabel>Department &amp; Batch</FieldLabel>
              <Input type="text" disabled value={`${student.department} (${student.batch})`} />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <Button type="submit" size="sm">Save Changes</Button>
          </div>
        </form>
      </Card>

      <Card padding="sm">
        <h2 className="type-section-title pb-2 border-b border-[#E2E8F0]">Interview Preferences</h2>

        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <FieldLabel>Pacing Target</FieldLabel>
            <Select
              value={preferredPace}
              onChange={(e) => setPreferredPace(e.target.value)}
              className="w-full"
            >
              <option value="Measured (110-130 WPM)">Measured (110–130 WPM)</option>
              <option value="Standard (130-150 WPM)">Standard (130–150 WPM)</option>
              <option value="Brisk (150-170 WPM)">Brisk (150–170 WPM)</option>
            </Select>
          </div>

          <div>
            <FieldLabel>Feedback Detail</FieldLabel>
            <Select
              value={feedbackVerbosity}
              onChange={(e) => setFeedbackVerbosity(e.target.value)}
              className="w-full"
            >
              <option value="Quick bullet points">Quick bullet points</option>
              <option value="Comprehensive Viva Evaluation">Comprehensive evaluation</option>
              <option value="Code-only focus">Technical accuracy focus</option>
            </Select>
          </div>
        </div>
      </Card>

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
