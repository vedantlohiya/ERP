import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button';

export const TableContainer: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <div className={`bg-white border border-[#E2E8F0] rounded-md overflow-hidden ${className}`}>
    {children}
  </div>
);

export const TableWrapper: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => (
  <div className="overflow-x-auto max-h-[560px] overflow-y-auto">
    <table className="w-full text-left border-collapse">{children}</table>
  </div>
);

export const TableHead: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <thead className="sticky top-0 z-10 bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
    {children}
  </thead>
);

export const TableBody: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <tbody className="divide-y divide-[#E2E8F0] text-[13px]">{children}</tbody>
);

export const TableRow: React.FC<
  React.HTMLAttributes<HTMLTableRowElement> & { highlighted?: boolean }
> = ({ highlighted, className = '', children, ...props }) => (
  <tr
    className={`${
      highlighted ? 'bg-blue-50/70' : 'hover:bg-slate-50/80'
    } transition-colors ${className}`}
    {...props}
  >
    {children}
  </tr>
);

export const TableTh: React.FC<
  React.ThHTMLAttributes<HTMLTableCellElement>
> = ({ className = '', children, ...props }) => (
  <th className={`py-2 px-3 font-medium whitespace-nowrap ${className}`} {...props}>
    {children}
  </th>
);

export const TableTd: React.FC<
  React.TdHTMLAttributes<HTMLTableCellElement>
> = ({ className = '', children, ...props }) => (
  <td className={`py-2 px-3 tabular-nums ${className}`} {...props}>
    {children}
  </td>
);

export const PaginationBar: React.FC<{
  page: number;
  totalPages: number;
  totalItems: number;
  onPageChange: (nextPage: number) => void;
}> = ({ page, totalPages, totalItems, onPageChange }) => {
  if (totalPages <= 1) return null;
  return (
    <div className="px-3 py-2 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between text-xs text-[#64748B]">
      <span className="tabular-nums">
        Page {page} of {totalPages} ({totalItems})
      </span>
      <div className="flex items-center gap-1.5">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1}
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Prev</span>
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          disabled={page >= totalPages}
        >
          <span>Next</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </Button>
      </div>
    </div>
  );
};
