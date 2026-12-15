import React from 'react';
import { GraduationCap, ShieldCheck, ChevronRight } from 'lucide-react';
import { CodexaLogo } from '../common/CodexaLogo';

interface PortalSelectProps {
  onSelectStudent: () => void;
  onSelectAdmin: () => void;
}

export const PortalSelect: React.FC<PortalSelectProps> = ({
  onSelectStudent,
  onSelectAdmin,
}) => {
  return (
    <div className="min-h-screen portal-backdrop flex flex-col justify-center items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-5">
          <div className="flex items-center gap-2.5">
            <CodexaLogo size="md" showText={false} />
            <h1 className="type-page-title">Codexa</h1>
          </div>
          <p className="type-meta mt-1.5">
            Enterprise Technical Assessment &amp; AI Viva Platform
          </p>
        </div>

        <div className="space-y-2.5">
          <button
            onClick={onSelectStudent}
            className="w-full bg-white border border-[#E2E8F0] hover:border-[#2563EB] hover:-translate-y-0.5 rounded-md px-4 py-3 flex items-center justify-between group cursor-pointer text-left transition-all shadow-2xs"
          >
            <div className="flex items-center gap-2.5">
              <GraduationCap className="w-4 h-4 text-[#475569] group-hover:text-[#2563EB] transition-colors shrink-0" />
              <span className="type-card-title">Student Portal</span>
            </div>
            <ChevronRight className="w-4 h-4 text-[#94A3B8] group-hover:text-[#2563EB] transition-colors shrink-0" />
          </button>

          <button
            onClick={onSelectAdmin}
            className="w-full bg-white border border-[#E2E8F0] hover:border-[#0D9488] hover:-translate-y-0.5 rounded-md px-4 py-3 flex items-center justify-between group cursor-pointer text-left transition-all shadow-2xs"
          >
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#475569] group-hover:text-[#0D9488] transition-colors shrink-0" />
              <span className="type-card-title">Admin Console</span>
            </div>
            <ChevronRight className="w-4 h-4 text-[#94A3B8] group-hover:text-[#0D9488] transition-colors shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
};
