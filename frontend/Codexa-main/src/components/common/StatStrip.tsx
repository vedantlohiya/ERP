import React from 'react';

export interface StatStripItem {
  label: string;
  value: React.ReactNode;
  delta?: string;
  deltaTone?: 'positive' | 'negative' | 'neutral';
  tone?: 'default' | 'negative';
}

export const StatStrip: React.FC<{ items: StatStripItem[] }> = ({ items }) => {
  const colsClass =
    items.length === 3 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2 lg:grid-cols-4';

  const getPercentage = (val: React.ReactNode): number | null => {
    if (typeof val !== 'string') return null;
    const match = val.trim().match(/^(\d+(?:\.\d+)?)%$/);
    if (!match) return null;
    const n = Number(match[1]);
    return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : null;
  };

  return (
    <div
      className={`bg-white border border-[#E2E8F0] rounded-md grid ${colsClass} divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] overflow-hidden`}
    >
      {items.map((item) => {
        const pct = getPercentage(item.value);
        const deltaClass =
          item.deltaTone === 'positive'
            ? 'bg-emerald-50 text-[#15803D] border-emerald-200'
            : item.deltaTone === 'negative'
            ? 'bg-red-50 text-[#B91C1C] border-red-200'
            : 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]';

        return (
          <div key={item.label} className="relative px-3.5 py-2 flex flex-col justify-between">
            <span className="type-meta truncate">{item.label}</span>
            <div className="mt-0.5 flex items-baseline justify-between gap-2">
              <span
                className={`text-lg font-semibold tabular-nums tracking-tight ${
                  item.tone === 'negative' ? 'text-[#B91C1C]' : 'text-[#0F172A]'
                }`}
              >
                {item.value}
              </span>
              {item.delta && (
                <span
                  className={`text-[11px] font-medium px-1.5 py-0.5 rounded border whitespace-nowrap tabular-nums ${deltaClass}`}
                >
                  {item.delta}
                </span>
              )}
            </div>
            {pct !== null && (
              <div className="mt-1.5 w-full h-0.5 bg-[#E2E8F0] rounded-full overflow-hidden">
                <div className="h-full bg-[#183653]" style={{ width: `${pct}%` }} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
