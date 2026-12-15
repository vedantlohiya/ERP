import React from 'react';
import { PortalLoginForm } from './PortalLoginForm';

interface AdminLoginProps {
  onLogin: (identifier?: string, authenticatedUser?: any) => void;
  onBack: () => void;
}

export const AdminLogin: React.FC<AdminLoginProps> = ({ onLogin, onBack }) => {
  return (
    <PortalLoginForm
      portalTag="Admin"
      portalTagTone="teal"
      title="Admin Sign In"
      identifierLabel="Institutional Email"
      identifierType="email"
      identifierPlaceholder="marcus.vance@apex-tech.edu"
      rememberLabel="Remember this workstation"
      submitLabel="Sign In"
      loadingLabel="Signing in..."
      defaultIdentifier="marcus.vance@apex-tech.edu"
      defaultPassword="faculty2026"
      emptyIdentifierError="Enter your institutional email."
      emptyPasswordError="Enter your password."
      recoveryTitle="Password Recovery"
      recoveryDescription="Default admin password:"
      onLogin={onLogin}
      onBack={onBack}
    />
  );
};
