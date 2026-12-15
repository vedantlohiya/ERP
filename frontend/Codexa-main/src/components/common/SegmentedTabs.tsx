import React from 'react';

export interface TabOption<T extends string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
}

interface SegmentedTabsProps<T extends string> {
  options: readonly TabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  className = '',
}: SegmentedTabsProps<T>) {
  return (
    <div
      className={`inline-flex items-center gap-0.5 bg-[#F1F5F9] p-0.5 rounded-md border border-[#E2E8F0] overflow-x-auto max-w-full ${className}`}
    >
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-[4px] transition-colors cursor-pointer shrink-0 ${
              active
                ? 'bg-white text-[#0F172A] shadow-xs border border-[#E2E8F0]'
                : 'text-[#64748B] hover:text-[#0F172A] border border-transparent'
            }`}
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
