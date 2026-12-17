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
    <main className="flex min-h-screen items-center justify-center bg-[#f6f7f6] px-4 py-10 text-slate-900">
      <section
        role="alert"
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#113831]/75">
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
            className="h-9 cursor-pointer rounded-lg bg-[#113831] px-4 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#0c2924]"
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
