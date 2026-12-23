'use client';

import { FileSpreadsheet } from 'lucide-react';

type ExportExcelButtonProps = {
  count: number;
  onClick: () => void;
};

export default function ExportExcelButton({
  count,
  onClick,
}: ExportExcelButtonProps) {
  return (
    <button
      type="button"
      disabled={count === 0}
      onClick={onClick}
      title={
        count === 0
          ? 'No filtered records to export'
          : `Download ${count} filtered ${count === 1 ? 'record' : 'records'} as Excel`
      }
      className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-700/25 bg-gradient-to-b from-emerald-50 to-emerald-100/70 px-3 text-xs font-semibold text-emerald-800 shadow-2xs transition-all hover:border-emerald-700/40 hover:from-emerald-100 hover:to-emerald-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:from-transparent disabled:to-transparent disabled:bg-slate-100 disabled:text-slate-400 disabled:shadow-none"
    >
      <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>Download Excel</span>
    </button>
  );
}
