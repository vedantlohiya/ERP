import React, { useState } from 'react';
import { Eye, EyeOff, ArrowLeft } from 'lucide-react';
import { CodexaLogo } from '../common/CodexaLogo';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { FieldLabel, Input } from '../common/FormControls';
import { api, ApiError } from '../../services/api';

interface PortalLoginFormProps {
  portalTag: string;
  portalTagTone?: 'blue' | 'teal';
  title: string;
  identifierLabel: string;
  identifierType?: 'text' | 'email';
  identifierPlaceholder: string;
  rememberLabel: string;
  submitLabel: string;
  loadingLabel: string;
  defaultIdentifier: string;
  defaultPassword: string;
  emptyIdentifierError: string;
  emptyPasswordError: string;
  recoveryTitle: string;
  recoveryDescription: string;
  onLogin: (identifier?: string, authenticatedUser?: any) => void;
  onBack: () => void;
}

export const PortalLoginForm: React.FC<PortalLoginFormProps> = ({
  portalTag,
  title,
  identifierLabel,
  identifierType = 'text',
  identifierPlaceholder,
  rememberLabel,
  submitLabel,
  loadingLabel,
  defaultIdentifier,
  defaultPassword,
  emptyIdentifierError,
  emptyPasswordError,
  recoveryTitle,
  recoveryDescription,
  onLogin,
  onBack,
}) => {
  const [identifier, setIdentifier] = useState(defaultIdentifier);
  const [password, setPassword] = useState(defaultPassword);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showForgotModal, setShowForgotModal] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim()) {
      setError(emptyIdentifierError);
      return;
    }
    if (!password.trim()) {
      setError(emptyPasswordError);
      return;
    }
    setError(null);
    setIsLoading(true);
    try {
      const result = await api.login(identifier.trim(), password);
      const userRole = result?.user?.role;
      const isAdminPortal = portalTag.toLowerCase() === 'admin';
      if (isAdminPortal && userRole !== 'admin' && userRole !== 'faculty') {
        setError('This account does not have Administrator privileges.');
        return;
      }
      if (!isAdminPortal && userRole !== 'student') {
        setError('Use the Admin Console sign-in for staff credentials.');
        return;
      }
      onLogin(result.user.email || identifier.trim(), result.user);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message || 'Authentication failed.');
      } else if (password === defaultPassword) {
        // Offline standalone UI fallback when FastAPI server is not running
        onLogin(identifier.trim());
      } else {
        setError('Backend server unreachable. Start FastAPI or use demo credentials.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center items-center px-4 py-10">
      <div className="w-full max-w-sm bg-white border border-[#E2E8F0] rounded-md p-5 sm:p-6">
        <div className="mb-5">
          <div className="flex items-center justify-between">
            <CodexaLogo size="sm" />
            <span className="type-meta">{portalTag}</span>
          </div>
          <h1 className="type-page-title mt-4">{title}</h1>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {error && (
            <div className="p-2.5 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-md">
              {error}
            </div>
          )}

          <div>
            <FieldLabel htmlFor="portal-identifier">{identifierLabel}</FieldLabel>
            <Input
              id="portal-identifier"
              type={identifierType}
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder={identifierPlaceholder}
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <FieldLabel htmlFor="portal-password" className="mb-0">
                Password
              </FieldLabel>
              <button
                type="button"
                onClick={() => setShowForgotModal(true)}
                className="text-xs text-[#2563EB] hover:underline cursor-pointer"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative">
              <Input
                id="portal-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="pr-9"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#64748B] cursor-pointer select-none">
            <input
              type="checkbox"
              defaultChecked
              className="w-3.5 h-3.5 rounded border-[#CBD5E1] accent-[#183653]"
            />
            <span>{rememberLabel}</span>
          </label>

          <Button type="submit" disabled={isLoading} className="w-full">
            {isLoading ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>{loadingLabel}</span>
              </>
            ) : (
              <span>{submitLabel}</span>
            )}
          </Button>
        </form>

        <div className="mt-5 pt-4 border-t border-[#E2E8F0] text-center">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#0F172A] cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
        </div>
      </div>

      <Modal
        open={showForgotModal}
        onClose={() => setShowForgotModal(false)}
        title={recoveryTitle}
        maxWidthClass="max-w-sm"
        footer={<Button onClick={() => setShowForgotModal(false)}>Close</Button>}
      >
        <p className="type-body">
          {recoveryDescription}{' '}
          <strong className="font-medium text-[#0F172A]">{defaultPassword}</strong>
        </p>
      </Modal>
    </div>
  );
};
