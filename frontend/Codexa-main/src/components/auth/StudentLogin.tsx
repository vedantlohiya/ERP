import React from 'react';
import { PortalLoginForm } from './PortalLoginForm';

interface StudentLoginProps {
  onLogin: (identifier?: string, authenticatedUser?: any) => void;
  onBack: () => void;
}

export const StudentLogin: React.FC<StudentLoginProps> = ({ onLogin, onBack }) => {
  return (
    <PortalLoginForm
      portalTag="Student"
      portalTagTone="blue"
      title="Student Sign In"
      identifierLabel="Email or Roll Number"
      identifierType="text"
      identifierPlaceholder="vedant.lohiya@student.edu"
      rememberLabel="Remember this browser"
      submitLabel="Sign In"
      loadingLabel="Signing in..."
      defaultIdentifier="vedant.lohiya@student.edu"
      defaultPassword="student2026"
      emptyIdentifierError="Enter your student email or roll number."
      emptyPasswordError="Enter your password."
      recoveryTitle="Password Recovery"
      recoveryDescription="Default student password:"
      onLogin={onLogin}
      onBack={onBack}
    />
  );
};
