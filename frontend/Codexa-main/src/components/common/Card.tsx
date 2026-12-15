import React from 'react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  padding?: 'none' | 'sm' | 'md';
}

export const Card: React.FC<CardProps> = ({
  children,
  className = '',
  padding = 'md',
}) => {
  const padClass =
    padding === 'none' ? '' : padding === 'sm' ? 'p-2.5 sm:p-3' : 'p-3.5';

  return (
    <div className={`bg-white border border-[#E2E8F0] rounded-md ${padClass} ${className}`}>
      {children}
    </div>
  );
};
