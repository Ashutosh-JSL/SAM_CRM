'use client';

import { useEffect, useRef, useState } from 'react';
import FieldError from '@/app/components/FieldError';
import { validateTextLength } from '@/app/lib/formValidation';
import type { DeactivateTarget, EditTarget } from './types';

type EditMasterModalProps = {
  target: EditTarget;
  isSubmitting: boolean;
  onCancel: () => void;
  onSubmit: (nextValue: string) => Promise<void>;
};

export function EditMasterModal({
  target,
  isSubmitting,
  onCancel,
  onSubmit,
}: EditMasterModalProps) {
  const isEmployee = target.type === 'employee';
  const [value, setValue] = useState(
    isEmployee ? target.value.toUpperCase() : target.value,
  );
  const [error, setError] = useState<string | undefined>(undefined);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const onCancelRef = useRef(onCancel);

  useEffect(() => {
    onCancelRef.current = onCancel;
  }, [onCancel]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onCancelRef.current();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSubmitting]);

  const validate = (nextValue: string) =>
    validateTextLength(nextValue, target.label, {
      required: !isEmployee,
      maxLength: target.maxLength,
    });

  const handleFormSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextError = validate(value);
    setError(nextError);
    if (nextError) {
      inputRef.current?.focus();
      return;
    }

    await onSubmit(isEmployee ? value.trim().toUpperCase() : value.trim());
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 px-4 backdrop-blur-[2px]"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          onCancel();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="master-edit-dialog-title"
        className="w-full max-w-md rounded-2xl border border-[var(--ml-rule)] bg-gradient-to-b from-white to-[#f8fafc] p-6 shadow-xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[var(--ml-rule)] pb-3">
          <h2
            id="master-edit-dialog-title"
            className="master-display text-base font-semibold text-[var(--ml-ink)]"
          >
            {isEmployee
              ? `Update Employee Role (${target.id})`
              : `Rename ${target.label}`}
          </h2>
          <span className="master-mono rounded-md bg-[var(--ml-recessed)] px-2 py-0.5 text-[11px] font-medium text-[#1e3a5f]">
            #{target.id}
          </span>
        </div>

        {isEmployee ? (
          <p className="mt-3 text-xs leading-relaxed text-[var(--ml-ink-muted)]">
            Updating role for{' '}
            <span className="font-semibold text-[var(--ml-ink)]">
              {target.employeeName || target.id}
            </span>
            . Employee name is also refreshed automatically from Darwin if
            available.
          </p>
        ) : null}

        <form noValidate onSubmit={handleFormSubmit} className="mt-4 space-y-4">
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="master-edit-input"
                className="text-xs font-semibold text-[var(--ml-ink)]"
              >
                {target.label}
                {!isEmployee ? ' *' : ''}
              </label>
              <span className="master-mono text-[11px] text-[var(--ml-ink-muted)]">
                {value.length}/{target.maxLength}
              </span>
            </div>
            <input
              ref={inputRef}
              id="master-edit-input"
              type="text"
              required={!isEmployee}
              maxLength={target.maxLength}
              value={value}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'master-edit-input-error' : undefined}
              onChange={(event) => {
                const nextValue = isEmployee
                  ? event.target.value.toUpperCase()
                  : event.target.value;
                setValue(nextValue);
                if (error) {
                  setError(validate(nextValue));
                }
              }}
              className={`h-11 w-full rounded-xl border bg-white px-3.5 text-base text-[var(--ml-ink)] outline-none transition-colors sm:h-10 sm:text-sm ${
                isEmployee ? 'uppercase ' : ''
              }${
                error
                  ? 'border-red-400 focus:border-red-600 focus:ring-2 focus:ring-red-100'
                  : 'border-[var(--ml-rule)] focus:border-[#1e3a5f] focus:ring-2 focus:ring-[#1e3a5f]/15'
              }`}
            />
            <FieldError id="master-edit-input-error" message={error} />
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onCancel}
              className="h-11 cursor-pointer rounded-xl border border-[var(--ml-rule)] bg-white px-4 text-xs font-semibold text-[var(--ml-ink)] transition-colors hover:bg-[var(--ml-paper)] disabled:cursor-not-allowed disabled:opacity-50 sm:h-9"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              aria-busy={isSubmitting}
              className="h-11 cursor-pointer rounded-xl bg-gradient-to-b from-[#254773] to-[#193252] px-4 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all hover:from-[#1f3d63] hover:to-[#13263f] disabled:cursor-not-allowed disabled:from-transparent disabled:to-transparent disabled:bg-slate-300 disabled:shadow-none sm:h-9"
            >
              {isSubmitting ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

type ConfirmDeactivateMasterModalProps = {
  target: DeactivateTarget | null;
  isSubmitting: boolean;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
};

export function ConfirmDeactivateMasterModal({
  target,
  isSubmitting,
  onCancel,
  onConfirm,
}: ConfirmDeactivateMasterModalProps) {
  const cancelButtonRef = useRef<HTMLButtonElement | null>(null);
  const onCancelRef = useRef(onCancel);

  useEffect(() => {
    onCancelRef.current = onCancel;
  }, [onCancel]);

  useEffect(() => {
    if (!target) {
      return;
    }

    cancelButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onCancelRef.current();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [target, isSubmitting]);

  if (!target) {
    return null;
  }

  const typeLabel =
    target.type === 'function'
      ? 'Function'
      : target.type === 'work-center'
        ? 'Work Center'
        : target.type === 'shift'
          ? 'Shift'
          : 'Employee';

  const hasFunctionLinks =
    target.type === 'function' && (target.assignedCount ?? 0) > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 px-4 backdrop-blur-[2px]"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          onCancel();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="master-deactivate-title"
        aria-describedby="master-deactivate-desc"
        className="w-full max-w-md rounded-2xl border border-[var(--ml-rule)] bg-gradient-to-b from-white to-[#f8fafc] p-6 shadow-xl"
      >
        <h2
          id="master-deactivate-title"
          className="master-display text-base font-semibold text-[var(--ml-ink)]"
        >
          Deactivate {typeLabel}
        </h2>
        <p
          id="master-deactivate-desc"
          className="mt-2 text-sm leading-6 text-[var(--ml-ink-muted)]"
        >
          Deactivate{' '}
          <span className="font-semibold text-[var(--ml-ink)]">
            {target.title}
          </span>
          {target.subtitle ? (
            <>
              {' '}
              (<span className="master-mono">{target.subtitle}</span>)
            </>
          ) : null}
          ? Historical records remain intact, while active selection dropdowns
          will no longer include this item.
        </p>

        {hasFunctionLinks ? (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
            This function currently has{' '}
            <span className="master-mono font-semibold">
              {target.assignedCount}
            </span>{' '}
            active reporting assignment{target.assignedCount === 1 ? '' : 's'}.
            Reassign or deactivate those employees in Admin Portal before
            deactivating this function.
          </div>
        ) : null}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            ref={cancelButtonRef}
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            className="h-11 cursor-pointer rounded-xl border border-[var(--ml-rule)] bg-white px-4 text-xs font-semibold text-[var(--ml-ink)] transition-colors hover:bg-[var(--ml-paper)] disabled:cursor-not-allowed disabled:opacity-50 sm:h-9"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSubmitting || hasFunctionLinks}
            aria-busy={isSubmitting}
            onClick={() => void onConfirm()}
            className="h-11 cursor-pointer rounded-xl bg-gradient-to-b from-red-600 to-red-700 px-4 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all hover:from-red-700 hover:to-red-800 disabled:cursor-not-allowed disabled:from-transparent disabled:to-transparent disabled:bg-red-300 disabled:shadow-none sm:h-9"
          >
            {isSubmitting ? 'Deactivating...' : `Deactivate ${typeLabel}`}
          </button>
        </div>
      </div>
    </div>
  );
}
