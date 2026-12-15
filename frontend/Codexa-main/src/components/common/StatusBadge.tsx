import React from 'react';

interface StatusBadgeProps {
  status: string;
  type?: 'ready' | 'needs-practice' | 'marginal' | 'pending' | 'reviewed' | 'analysed' | 'neutral';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, type }) => {
  let inferredType = type;
  if (!inferredType) {
    const s = status.toLowerCase();
    if (s.includes('needs practice') || s.includes('danger') || s.includes('high') || s.includes('absent') || s.includes('needs focus')) {
      inferredType = 'needs-practice';
    } else if (s.includes('marginal') || s.includes('pending') || s.includes('medium') || s.includes('developing')) {
      inferredType = 'marginal';
    } else if (s.includes('ready') || s.includes('reviewed') || s.includes('live') || s.includes('strong') || s.includes('clean')) {
      inferredType = 'ready';
    } else {
      inferredType = 'neutral';
    }
  }

  const colorClass = {
    ready: 'text-[#15803D]',
    reviewed: 'text-[#15803D]',
    'needs-practice': 'text-[#B91C1C]',
    marginal: 'text-[#B45309]',
    pending: 'text-[#B45309]',
    analysed: 'text-[#334155]',
    neutral: 'text-[#64748B]',
  }[inferredType];

  return (
    <span className={`inline-block text-xs font-medium whitespace-nowrap ${colorClass}`}>
      {status}
    </span>
  );
};
