import React from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}) => {
  const variantClasses = {
    primary: 'bg-[#183653] hover:bg-[#254B70] text-white border border-transparent',
    secondary: 'bg-white hover:bg-[#F8FAFC] text-[#0F172A] border border-[#CBD5E1]',
    ghost: 'bg-transparent hover:bg-[#F1F5F9] text-[#475569] hover:text-[#0F172A] border border-transparent',
    danger: 'bg-white hover:bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]',
  }[variant];

  const sizeClasses = {
    sm: 'h-7 px-2.5 text-xs',
    md: 'h-8 px-3 text-[13px]',
  }[size];

  return (
    <button
      className={`btn-interactive inline-flex items-center justify-center gap-1.5 font-medium rounded-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${variantClasses} ${sizeClasses} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};
