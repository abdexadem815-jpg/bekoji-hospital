import React from 'react';
import { Link } from 'react-router-dom';

interface StatTileProps {
  label: string;
  value: number | string;
  hint?: string;
  to?: string;
  accent?: 'teal' | 'lime' | 'neutral';
}

export function StatTile({ label, value, hint, to, accent = 'neutral' }: StatTileProps) {
  const valueColor =
    accent === 'teal'
      ? 'text-[#0F5E59]'
      : accent === 'lime'
        ? 'text-[#4D7C0F]'
        : 'text-slate-900';

  const content = (
    <div className="rounded-lg border border-slate-200 bg-white px-4 py-3.5 transition-colors hover:border-slate-300">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1.5 text-2xl font-bold tracking-tight tabular-nums ${valueColor}`}>
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );

  if (to) {
    return (
      <Link to={to} className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5E59] rounded-lg">
        {content}
      </Link>
    );
  }
  return content;
}
