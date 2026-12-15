import React from 'react';
import { Search } from 'lucide-react';

export const FieldLabel: React.FC<{
  htmlFor?: string;
  children: React.ReactNode;
  className?: string;
}> = ({ htmlFor, children, className = '' }) => (
  <label htmlFor={htmlFor} className={`block text-xs font-medium text-[#334155] mb-1 ${className}`}>
    {children}
  </label>
);

export const Input: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = ({
  className = '',
  autoComplete = 'off',
  ...props
}) => (
  <input
    autoComplete={autoComplete}
    className={`w-full h-8 px-2.5 text-[13px] bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] placeholder:text-[#94A3B8] interactive-input disabled:bg-[#F8FAFC] disabled:text-[#64748B] disabled:border-[#E2E8F0] disabled:cursor-not-allowed ${className}`}
    {...props}
  />
);

export const SearchInput: React.FC<
  React.InputHTMLAttributes<HTMLInputElement> & { containerClassName?: string }
> = ({ containerClassName = '', className = '', autoComplete = 'off', ...props }) => (
  <div className={`relative ${containerClassName}`}>
    <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
    <input
      type="text"
      autoComplete={autoComplete}
      className={`w-full h-8 pl-8 pr-2.5 text-[13px] bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] placeholder:text-[#94A3B8] interactive-input ${className}`}
      {...props}
    />
  </div>
);

export const Select: React.FC<React.SelectHTMLAttributes<HTMLSelectElement>> = ({
  className = '',
  children,
  ...props
}) => (
  <select
    className={`h-8 px-2.5 text-[13px] bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] font-medium interactive-input cursor-pointer ${className}`}
    {...props}
  >
    {children}
  </select>
);

export const Textarea: React.FC<React.TextareaHTMLAttributes<HTMLTextAreaElement>> = ({
  className = '',
  autoComplete = 'off',
  ...props
}) => (
  <textarea
    autoComplete={autoComplete}
    className={`w-full px-2.5 py-2 text-[13px] bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] placeholder:text-[#94A3B8] interactive-input leading-relaxed ${className}`}
    {...props}
  />
);
