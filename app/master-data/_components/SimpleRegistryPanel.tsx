'use client';

import { useMemo, useState } from 'react';
import FieldError from '@/app/components/FieldError';
import { validateTextLength } from '@/app/lib/formValidation';
import type { DeactivateTarget, EditTarget } from './types';

export type SimpleRegistryItem = {
  id: number;
  name: string;
  assignedCount?: number;
  updatedBy?: string | null;
  updatedAt?: string | null;
};

type SimpleRegistryConfig = {
  type: 'function' | 'shift' | 'work-center';
  indexCode: string;
  eyebrow: string;
  composerTitle: string;
  composerDescription: string;
  directoryTitle: string;
  directorySubtitle: string;
  inputId: string;
  fieldLabel: string;
  placeholder: string;
  submitLabel: string;
  searchPlaceholder: string;
  emptyMessage: string;
  loadingMessage: string;
  idPrefix: string;
  maxLength: number;
  duplicateError: string;
  requiredLabel: string;
  showUsageColumn?: boolean;
};

type SimpleRegistryPanelProps = {
  config: SimpleRegistryConfig;
  items: SimpleRegistryItem[];
  isLoadingMasters: boolean;
  isSaving: boolean;
  isAdmin: boolean;
  onCreate: (name: string) => Promise<boolean>;
  onRequestEdit: (target: EditTarget) => void;
  onRequestDeactivate: (target: DeactivateTarget) => void;
};

export default function SimpleRegistryPanel({
  config,
  items,
  isLoadingMasters,
  isSaving,
  isAdmin,
  onCreate,
  onRequestEdit,
  onRequestDeactivate,
}: SimpleRegistryPanelProps) {
  const [nameInput, setNameInput] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState('');

  const validateName = (value: string): string | undefined => {
    const lengthError = validateTextLength(value, config.requiredLabel, {
      required: true,
      maxLength: config.maxLength,
    });
    if (lengthError) {
      return lengthError;
    }

    const normalized = value.trim().toUpperCase();
    if (
      items.some((item) => item.name.trim().toUpperCase() === normalized)
    ) {
      return config.duplicateError;
    }

    return undefined;
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return items;
    }
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        String(item.id).includes(q) ||
        `${config.idPrefix}-${String(item.id).padStart(3, '0')}`
          .toLowerCase()
          .includes(q),
    );
  }, [config.idPrefix, items, searchQuery]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextError = validateName(nameInput);
    setFieldError(nextError);

    if (nextError) {
      document.getElementById(config.inputId)?.focus();
      return;
    }

    const ok = await onCreate(nameInput.trim());
    if (ok) {
      setNameInput('');
      setFieldError(undefined);
    }
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[410px_minmax(0,1fr)] xl:items-start">
      {/* Left Rail — Architectural Composer */}
      <section className="rounded-2xl border border-[var(--ml-rule)] bg-gradient-to-br from-white via-white to-[#f5f8fc] p-5 shadow-xs sm:p-6">
        <div className="border-b border-[var(--ml-rule)] pb-4">
          <div className="flex items-center justify-between gap-2">
            <span className="master-mono rounded-sm border border-[var(--ml-rule)] bg-[var(--ml-recessed)] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#1e3a5f]">
              {config.indexCode} // {config.eyebrow}
            </span>
            <span className="master-mono text-[11px] text-[var(--ml-ink-muted)]">
              Max {config.maxLength} chars
            </span>
          </div>
          <h3 className="master-display mt-3 text-lg font-semibold tracking-tight text-[var(--ml-ink)]">
            {config.composerTitle}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[var(--ml-ink-muted)]">
            {config.composerDescription}
          </p>
        </div>

        <form noValidate onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor={config.inputId}
                className="text-xs font-semibold text-[var(--ml-ink)]"
              >
                {config.fieldLabel}
              </label>
              <span className="master-mono text-[11px] tabular-nums text-[var(--ml-ink-muted)]">
                {nameInput.length}/{config.maxLength}
              </span>
            </div>
            <input
              id={config.inputId}
              type="text"
              required
              maxLength={config.maxLength}
              value={nameInput}
              aria-invalid={Boolean(fieldError)}
              aria-describedby={
                fieldError ? `${config.inputId}-error` : undefined
              }
              onChange={(event) => {
                const nextValue = event.target.value;
                setNameInput(nextValue);
                if (fieldError) {
                  setFieldError(validateName(nextValue));
                }
              }}
              onBlur={() => setFieldError(validateName(nameInput))}
              className={`h-11 w-full rounded-xl border bg-white px-3.5 text-base text-[var(--ml-ink)] outline-none transition-colors duration-150 sm:h-10 sm:text-sm ${
                fieldError
                  ? 'border-red-400 focus:border-red-600 focus:ring-2 focus:ring-red-100'
                  : 'border-[var(--ml-rule)] focus:border-[#1e3a5f] focus:ring-2 focus:ring-[#1e3a5f]/15'
              }`}
              placeholder={config.placeholder}
            />
            <FieldError id={`${config.inputId}-error`} message={fieldError} />
          </div>

          <button
            type="submit"
            disabled={isSaving || isLoadingMasters}
            aria-busy={isSaving}
            className="inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-xl bg-gradient-to-b from-[#254773] to-[#193252] px-4 text-xs font-semibold tracking-wide text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all duration-150 hover:from-[#1f3d63] hover:to-[#13263f] disabled:cursor-not-allowed disabled:from-transparent disabled:to-transparent disabled:bg-slate-300 disabled:text-slate-600 disabled:shadow-none sm:h-10"
          >
            {isSaving ? 'Saving Record...' : config.submitLabel}
          </button>
        </form>
      </section>

      {/* Right Rail — Searchable Directory Ledger */}
      <section className="min-w-0 overflow-hidden rounded-2xl border border-[var(--ml-rule)] bg-gradient-to-b from-white to-[#fafcfe] shadow-xs">
        <div className="flex flex-col gap-3 border-b border-[var(--ml-rule)] bg-gradient-to-b from-white to-[#f6f8fc] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="master-display text-base font-semibold text-[var(--ml-ink)]">
                {config.directoryTitle}
              </h3>
              <span className="master-mono rounded-md border border-[var(--ml-rule)] bg-[var(--ml-recessed)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#1e3a5f]">
                {filteredItems.length}
                {searchQuery.trim() ? ` / ${items.length}` : ''}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[var(--ml-ink-muted)]">
              {config.directorySubtitle}
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <label htmlFor={`${config.inputId}-search`} className="sr-only">
              {config.searchPlaceholder}
            </label>
            <input
              id={`${config.inputId}-search`}
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={config.searchPlaceholder}
              className="h-10 w-full rounded-xl border border-[var(--ml-rule)] bg-[var(--ml-paper)] px-3 text-sm text-[var(--ml-ink)] outline-none transition-colors placeholder:text-[var(--ml-ink-subtle)] focus:border-[#1e3a5f] focus:bg-white focus:ring-2 focus:ring-[#1e3a5f]/15 sm:h-9 sm:text-xs"
            />
          </div>
        </div>

        {/* Mobile Cards */}
        <div className="divide-y divide-[var(--ml-rule)] md:hidden">
          {isLoadingMasters && items.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-[var(--ml-ink-muted)]">
              {config.loadingMessage}
            </div>
          ) : filteredItems.length > 0 ? (
            filteredItems.map((item) => {
              const code = `${config.idPrefix}-${String(item.id).padStart(3, '0')}`;
              return (
                <article key={item.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="master-mono text-[11px] font-semibold text-[#1e3a5f]">
                        {code} · ID {item.id}
                      </span>
                      <p className="mt-0.5 text-sm font-semibold text-[var(--ml-ink)]">
                        {item.name}
                      </p>
                    </div>
                    {config.showUsageColumn ? (
                      <span className="master-mono shrink-0 rounded-md border border-[var(--ml-rule)] bg-[var(--ml-recessed)] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[var(--ml-ink)]">
                        {item.assignedCount ?? 0} linked
                      </span>
                    ) : null}
                  </div>

                  {isAdmin ? (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onRequestEdit({
                            type: config.type,
                            id: item.id,
                            label: config.requiredLabel,
                            value: item.name,
                            maxLength: config.maxLength,
                          })
                        }
                        className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-lg border border-[var(--ml-rule)] bg-white px-3 text-xs font-semibold text-[var(--ml-ink)] transition-colors hover:border-[#1e3a5f] hover:text-[#1e3a5f]"
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onRequestDeactivate({
                            type: config.type,
                            id: item.id,
                            title: item.name,
                            subtitle: code,
                            assignedCount: item.assignedCount,
                          })
                        }
                        className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-lg border border-red-200 bg-red-50/70 px-3 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100"
                      >
                        Deactivate
                      </button>
                    </div>
                  ) : null}
                </article>
              );
            })
          ) : (
            <div className="px-5 py-10 text-center text-xs text-[var(--ml-ink-muted)]">
              {searchQuery.trim()
                ? 'No records match your filter.'
                : config.emptyMessage}
            </div>
          )}
        </div>

        {/* Desktop Ledger Table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="master-mono border-b border-[var(--ml-rule)] bg-gradient-to-b from-[#f5f7fb] to-[#ecf0f6] text-[11px] font-semibold uppercase tracking-wider text-[var(--ml-ink-muted)]">
              <tr>
                <th scope="col" className="w-36 px-5 py-3">
                  Reference ID
                </th>
                <th scope="col" className="px-5 py-3">
                  {config.requiredLabel}
                </th>
                {config.showUsageColumn ? (
                  <th scope="col" className="w-40 px-5 py-3">
                    Reporting Links
                  </th>
                ) : null}
                {isAdmin ? (
                  <th scope="col" className="w-44 px-5 py-3 text-right">
                    Actions
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ml-rule-soft)]">
              {isLoadingMasters && items.length === 0 ? (
                <tr>
                  <td
                    colSpan={
                      2 + (config.showUsageColumn ? 1 : 0) + (isAdmin ? 1 : 0)
                    }
                    className="px-5 py-10 text-center text-xs text-[var(--ml-ink-muted)]"
                  >
                    {config.loadingMessage}
                  </td>
                </tr>
              ) : filteredItems.length > 0 ? (
                filteredItems.map((item) => {
                  const code = `${config.idPrefix}-${String(item.id).padStart(3, '0')}`;
                  return (
                    <tr
                      key={item.id}
                      className="transition-colors duration-150 hover:bg-[var(--ml-paper-soft)]"
                    >
                      <td className="master-mono px-5 py-3.5 text-xs font-semibold tabular-nums text-[#1e3a5f]">
                        <span>{code}</span>
                        <span className="ml-2 font-normal text-[var(--ml-ink-muted)]">
                          #{item.id}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-sm font-medium text-[var(--ml-ink)]">
                        {item.name}
                      </td>
                      {config.showUsageColumn ? (
                        <td className="px-5 py-3.5">
                          <span
                            className={`master-mono inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium tabular-nums ${
                              (item.assignedCount ?? 0) > 0
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'border-[var(--ml-rule)] bg-[var(--ml-recessed)] text-[var(--ml-ink-muted)]'
                            }`}
                          >
                            {item.assignedCount ?? 0} assigned
                          </span>
                        </td>
                      ) : null}
                      {isAdmin ? (
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                onRequestEdit({
                                  type: config.type,
                                  id: item.id,
                                  label: config.requiredLabel,
                                  value: item.name,
                                  maxLength: config.maxLength,
                                })
                              }
                              className="h-8 cursor-pointer rounded-lg border border-[var(--ml-rule)] bg-white px-2.5 text-xs font-medium text-[var(--ml-ink)] transition-colors hover:border-[#1e3a5f] hover:text-[#1e3a5f]"
                            >
                              Rename
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onRequestDeactivate({
                                  type: config.type,
                                  id: item.id,
                                  title: item.name,
                                  subtitle: code,
                                  assignedCount: item.assignedCount,
                                })
                              }
                              className="h-8 cursor-pointer rounded-lg border border-red-200 bg-red-50/70 px-2.5 text-xs font-medium text-red-700 transition-colors hover:bg-red-100"
                            >
                              Deactivate
                            </button>
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan={
                      2 + (config.showUsageColumn ? 1 : 0) + (isAdmin ? 1 : 0)
                    }
                    className="px-5 py-10 text-center text-xs text-[var(--ml-ink-muted)]"
                  >
                    {searchQuery.trim()
                      ? 'No records match your filter.'
                      : config.emptyMessage}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
