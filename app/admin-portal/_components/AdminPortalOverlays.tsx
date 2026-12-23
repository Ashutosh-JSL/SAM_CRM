'use client';

import { useEffect, useRef } from 'react';
import type { AdminEmployee, Notification } from './types';

export function ConfirmDeactivateModal({
  employee,
  isDeactivating,
  onCancel,
  onConfirm,
}: {
  employee: AdminEmployee | null;
  isDeactivating: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const cancelButtonRef = useRef<HTMLButtonElement | null>(null);
  const onCancelRef = useRef(onCancel);

  useEffect(() => {
    onCancelRef.current = onCancel;
  }, [onCancel]);

  useEffect(() => {
    if (!employee) {
      return;
    }

    cancelButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isDeactivating) {
        onCancelRef.current();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [employee, isDeactivating]);

  if (!employee) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 px-4 backdrop-blur-[2px]"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isDeactivating) {
          onCancel();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="deactivate-dialog-title"
        aria-describedby="deactivate-dialog-desc"
        className="w-full max-w-md rounded-xl border border-slate-200 bg-gradient-to-b from-white to-[#f8fafc] p-6 shadow-xl"
      >
        <h2
          id="deactivate-dialog-title"
          className="text-base font-semibold text-slate-900"
        >
          Deactivate Reporting Assignment
        </h2>
        <p
          id="deactivate-dialog-desc"
          className="mt-2 text-sm leading-6 text-slate-600"
        >
          Deactivate the reporting assignment for{' '}
          <span className="font-semibold text-slate-900">
            {employee.EmployeeName || employee.EmployeeCode}
          </span>{' '}
          (<span className="font-mono">{employee.EmployeeCode}</span>)? Their
          record will be marked inactive in Reporting Team Master.
        </p>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            ref={cancelButtonRef}
            type="button"
            disabled={isDeactivating}
            onClick={onCancel}
            className="h-11 cursor-pointer rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 sm:h-9"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isDeactivating}
            aria-busy={isDeactivating}
            onClick={onConfirm}
            className="h-11 cursor-pointer rounded-lg bg-gradient-to-b from-red-600 to-red-700 px-4 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all hover:from-red-700 hover:to-red-800 disabled:cursor-not-allowed disabled:from-transparent disabled:to-transparent disabled:bg-red-300 disabled:shadow-none sm:h-9"
          >
            {isDeactivating ? 'Deactivating...' : 'Deactivate'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function NotificationStack({
  notifications,
  onClose,
}: {
  notifications: Notification[];
  onClose: (id: string) => void;
}) {
  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 left-4 right-4 z-50 flex flex-col gap-2 sm:left-auto sm:right-4 sm:w-full sm:max-w-sm"
    >
      {notifications.map((notification) => (
        <NotificationToast
          key={notification.id}
          notification={notification}
          onClose={() => onClose(notification.id)}
        />
      ))}
    </div>
  );
}

function NotificationToast({
  notification,
  onClose,
}: {
  notification: Notification;
  onClose: () => void;
}) {
  const { type, message } = notification;
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const timer = window.setTimeout(() => onCloseRef.current(), 10000);
    return () => window.clearTimeout(timer);
  }, []);

  const borderClass =
    type === 'success'
      ? 'border-emerald-200 text-emerald-900'
      : type === 'error'
        ? 'border-red-200 text-red-900'
        : 'border-slate-200 text-slate-900';

  return (
    <div
      role={type === 'error' ? 'alert' : 'status'}
      className={`flex items-start gap-3 rounded-xl border bg-gradient-to-b from-white to-[#f8fafc] px-4 py-3 shadow-lg ${borderClass}`}
    >
      <div className="mt-0.5 shrink-0" aria-hidden="true">
        {type === 'success' ? (
          <svg
            className="h-4 w-4 text-emerald-600"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
        ) : type === 'error' ? (
          <svg
            className="h-4 w-4 text-red-600"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
        ) : (
          <svg
            className="h-4 w-4 text-[#1e3a5f]"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold">
          {type === 'success'
            ? 'Success'
            : type === 'error'
              ? 'Error'
              : 'Information'}
        </p>
        <p className="mt-0.5 text-xs leading-5 text-slate-600">{message}</p>
      </div>
      <button
        type="button"
        onClick={onClose}
        className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 sm:h-7 sm:w-7"
        aria-label="Close notification"
      >
        <svg
          className="h-3.5 w-3.5"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M6 18L18 6M6 6l12 12"
          />
        </svg>
      </button>
    </div>
  );
}
