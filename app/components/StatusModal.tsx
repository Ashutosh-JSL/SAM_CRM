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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 px-4 backdrop-blur-[2px]"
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
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <h2
          id={titleId}
          className={`text-base font-semibold ${
            modal.tone === 'success' ? 'text-[#113831]' : 'text-red-700'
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
            className="h-9 cursor-pointer rounded-lg bg-[#113831] px-4 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#0c2924]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
