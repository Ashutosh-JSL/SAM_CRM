'use client';

import { useEffect, useId, useRef } from 'react';

export type StatusModalState = {
  title: string;
  message: string;
  tone: 'success' | 'error';
};

type StatusModalProps = {
  modal: StatusModalState | null;
  onClose: () => void;
};

export default function StatusModal({ modal, onClose }: StatusModalProps) {
  const titleId = useId();
  const descriptionId = useId();
  const okButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!modal) {
      return;
    }

    const previousFocused = document.activeElement as HTMLElement | null;
    okButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previousFocused?.focus?.();
    };
  }, [modal, onClose]);

  if (!modal) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 px-4 backdrop-blur-[2px]"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="w-full max-w-md rounded-xl border border-slate-200 bg-gradient-to-b from-white to-[#f8fafc] p-6 shadow-xl"
      >
        <h2
          id={titleId}
          className={`text-base font-semibold ${
            modal.tone === 'success' ? 'text-[#1e3a5f]' : 'text-red-700'
          }`}
        >
          {modal.title}
        </h2>
        <p id={descriptionId} className="mt-2 text-sm leading-6 text-slate-600">
          {modal.message}
        </p>
        <div className="mt-6 flex justify-end">
          <button
            ref={okButtonRef}
            type="button"
            onClick={onClose}
            className="h-9 cursor-pointer rounded-lg bg-gradient-to-b from-[#254773] to-[#193252] px-4 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-colors duration-150 hover:from-[#1f3d63] hover:to-[#13263f]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
