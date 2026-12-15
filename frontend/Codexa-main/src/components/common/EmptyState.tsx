import React from 'react';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  action,
}) => {
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-md p-6 text-center flex flex-col items-center justify-center">
      <div className="w-8 h-8 rounded-md bg-[#F1F5F9] text-[#64748B] flex items-center justify-center mb-2">
        {icon}
      </div>
      <p className="type-card-title">{title}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
};
