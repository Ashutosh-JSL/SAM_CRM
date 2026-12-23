'use client';

import Link from 'next/link';
import { useEffect } from 'react';

export default function ErrorPage({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error('Unhandled page error:', error);
  }, [error]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-transparent px-4 py-10 text-slate-900">
      <section
        role="alert"
        className="w-full max-w-md rounded-xl border border-[#dce2ea] bg-gradient-to-b from-white to-[#f8fafc] p-6 shadow-sm"
      >
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#1e3a5f]/80">
          Shift Accountability
        </p>
        <h1 className="mt-2 text-lg font-semibold text-slate-900">
          Something went wrong
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          An unexpected error occurred while loading this view. Try again or
          return to the workspace.
        </p>
        <div className="mt-6 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => unstable_retry()}
            className="h-9 cursor-pointer rounded-lg bg-gradient-to-b from-[#254773] to-[#193252] px-4 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-colors duration-150 hover:from-[#1f3d63] hover:to-[#13263f]"
          >
            Try again
          </button>
          <Link
            href="/weight-entries"
            className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-4 text-xs font-medium text-slate-700 transition-colors duration-150 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
          >
            Back to Workspace
          </Link>
        </div>
      </section>
    </main>
  );
}
