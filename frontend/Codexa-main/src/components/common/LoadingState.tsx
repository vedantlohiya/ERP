import React from 'react';

interface LoadingStateProps {
  label?: string;
}

export const LoadingState: React.FC<LoadingStateProps> = ({ label = 'Loading...' }) => {
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-md p-6 text-center flex flex-col items-center justify-center gap-2.5">
      <div className="w-5 h-5 border-2 border-[#183653] border-t-transparent rounded-full animate-spin" />
      <p className="type-body text-[#64748B]">{label}</p>
    </div>
  );
};
