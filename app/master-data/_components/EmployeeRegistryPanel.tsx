'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import FieldError from '@/app/components/FieldError';
import {
  FieldErrors,
  hasFieldErrors,
  validateEmployeeCode,
  validateTextLength,
} from '@/app/lib/formValidation';
import type {
  DarwinEmployeeLookup,
  DeactivateTarget,
  EditTarget,
  Employee,
  MasterDataResponse,
} from './types';

type EmployeeField = 'employeeId' | 'employeeRole';
type DarwinLookupStatus = 'idle' | 'loading' | 'found' | 'not-found';

type EmployeeRegistryPanelProps = {
  employees: Employee[];
  isLoadingMasters: boolean;
  isSaving: boolean;
  isAdmin: boolean;
  onCreateEmployee: (payload: {
    employeeId: string;
    name: string;
    role: string;
  }) => Promise<boolean>;
  onRequestEdit: (target: EditTarget) => void;
  onRequestDeactivate: (target: DeactivateTarget) => void;
};

export default function EmployeeRegistryPanel({
  employees,
  isLoadingMasters,
  isSaving,
  isAdmin,
  onCreateEmployee,
  onRequestEdit,
  onRequestDeactivate,
}: EmployeeRegistryPanelProps) {
  const [employeeId, setEmployeeId] = useState('');
  const [darwinProfile, setDarwinProfile] =
    useState<DarwinEmployeeLookup | null>(null);
  const [lookupStatus, setLookupStatus] =
    useState<DarwinLookupStatus>('idle');
  const [lookupMessage, setLookupMessage] = useState('');
  const [employeeRole, setEmployeeRole] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<EmployeeField>>(
    {},
  );
  const [searchQuery, setSearchQuery] = useState('');
  const roleWasEditedRef = useRef(false);
  const activeAbortRef = useRef<AbortController | null>(null);
  const lookupSeqRef = useRef(0);

  const validateEmployeeIdInput = useCallback(
    (value: string) => {
      const codeError = validateEmployeeCode(value, 'Employee ID', 50);
      if (codeError) {
        return codeError;
      }
      if (
        employees.some(
          (item) =>
            item.EmployeeID.trim().toUpperCase() === value.trim().toUpperCase(),
        )
      ) {
        return 'This employee is already registered in Master Data.';
      }
      return undefined;
    },
    [employees],
  );

  const validateRoleInput = (value: string) =>
    validateTextLength(value, 'Role', {
      required: false,
      maxLength: 50,
    });

  const runDarwinLookup = useCallback(
    async (rawCode: string, forceOverwriteRole = false) => {
      const trimmed = rawCode.trim();
      const formatError = validateEmployeeCode(trimmed, 'Employee ID', 50);

      if (!trimmed || formatError) {
        activeAbortRef.current?.abort();
        setDarwinProfile(null);
        setLookupStatus('idle');
        setLookupMessage('');
        return null;
      }

      activeAbortRef.current?.abort();
      const controller = new AbortController();
      activeAbortRef.current = controller;
      const requestSeq = ++lookupSeqRef.current;

      setLookupStatus('loading');
      setLookupMessage('');

      try {
        const response = await fetch(
          `/api/master-data?lookupEmployeeId=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal },
        );
        const data = (await response.json()) as MasterDataResponse;

        if (controller.signal.aborted || requestSeq !== lookupSeqRef.current) {
          return null;
        }

        if (!response.ok || !data.employee) {
          setDarwinProfile(null);
          setLookupStatus('not-found');
          setLookupMessage(
            data.message ??
              'Employee ID was not found in Darwin employee master.',
          );
          if (!roleWasEditedRef.current || forceOverwriteRole) {
            setEmployeeRole('');
          }
          return null;
        }

        const profile = data.employee;
        setDarwinProfile(profile);
        setLookupStatus('found');
        setLookupMessage('');

        if (!roleWasEditedRef.current || forceOverwriteRole) {
          setEmployeeRole(
            (profile.ExistingRole ?? profile.SuggestedRole ?? '').toUpperCase(),
          );
        }

        return profile;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return null;
        }

        if (requestSeq === lookupSeqRef.current) {
          setDarwinProfile(null);
          setLookupStatus('not-found');
          setLookupMessage('Could not query Darwin employee master.');
        }
        return null;
      }
    },
    [],
  );

  // Automatic debounced lookup whenever Employee ID is typed
  useEffect(() => {
    const trimmed = employeeId.trim();
    const formatError = validateEmployeeCode(trimmed, 'Employee ID', 50);

    if (!trimmed || formatError) {
      activeAbortRef.current?.abort();
      return;
    }

    const timer = window.setTimeout(() => {
      void runDarwinLookup(trimmed, true);
    }, 300);

    return () => {
      window.clearTimeout(timer);
    };
  }, [employeeId, runDarwinLookup]);

  useEffect(() => {
    return () => {
      activeAbortRef.current?.abort();
    };
  }, []);

  const alreadyRegisteredInList = useMemo(() => {
    const normalized = employeeId.trim().toUpperCase();
    if (!normalized) {
      return false;
    }
    return employees.some(
      (item) => item.EmployeeID.trim().toUpperCase() === normalized,
    );
  }, [employeeId, employees]);

  const isDuplicateEmployee =
    alreadyRegisteredInList || Boolean(darwinProfile?.AlreadyInMaster);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return employees;
    }
    return employees.filter((emp) =>
      [
        emp.EmployeeID,
        emp.EmployeeName ?? '',
        emp.Designation ?? '',
        emp.Department ?? '',
        emp.Role ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [employees, searchQuery]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    const nextErrors: FieldErrors<EmployeeField> = {
      employeeId: validateEmployeeIdInput(employeeId),
      employeeRole: validateRoleInput(employeeRole),
    };
    setFieldErrors(nextErrors);

    if (hasFieldErrors(nextErrors)) {
      const firstInvalid = nextErrors.employeeId
        ? 'master-employee-id'
        : 'master-employee-role';
      document.getElementById(firstInvalid)?.focus();
      return;
    }

    let activeProfile = darwinProfile;
    if (
      !activeProfile ||
      activeProfile.EmployeeID.trim().toUpperCase() !==
        employeeId.trim().toUpperCase()
    ) {
      activeProfile = await runDarwinLookup(employeeId.trim(), false);
    }

    if (!activeProfile) {
      setFieldErrors((current) => ({
        ...current,
        employeeId: 'Employee ID was not found in Darwin employee master.',
      }));
      document.getElementById('master-employee-id')?.focus();
      return;
    }

    if (activeProfile.AlreadyInMaster) {
      setFieldErrors((current) => ({
        ...current,
        employeeId: 'This employee is already registered in Master Data.',
      }));
      document.getElementById('master-employee-id')?.focus();
      return;
    }

    const resolvedName =
      activeProfile.EmployeeName?.trim() || activeProfile.EmployeeID;
    const resolvedRole = (
      employeeRole.trim() ||
      activeProfile.SuggestedRole ||
      ''
    )
      .slice(0, 50)
      .toUpperCase();

    const ok = await onCreateEmployee({
      employeeId: activeProfile.EmployeeID,
      name: resolvedName,
      role: resolvedRole,
    });

    if (ok) {
      setEmployeeId('');
      setDarwinProfile(null);
      setLookupStatus('idle');
      setLookupMessage('');
      setEmployeeRole('');
      roleWasEditedRef.current = false;
      setFieldErrors({});
    }
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[440px_minmax(0,1fr)] xl:items-start">
      {/* Left Rail — Darwin HRIS Lookup & Employee Composer */}
      <section className="rounded-2xl border border-[var(--ml-rule)] bg-gradient-to-br from-white via-white to-[#f5f8fc] p-5 shadow-xs sm:p-6">
        <div className="border-b border-[var(--ml-rule)] pb-4">
          <div className="flex items-center justify-between gap-2">
            <span className="master-mono rounded-sm border border-[var(--ml-rule)] bg-[var(--ml-recessed)] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#1e3a5f]">
              01 // Darwin HRIS Sync
            </span>
            <span className="master-mono text-[11px] text-[var(--ml-ink-muted)]">
              Auto-Fetch Active
            </span>
          </div>
          <h3 className="master-display mt-3 text-lg font-semibold tracking-tight text-[var(--ml-ink)]">
            Register Sign-Off Employee
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[var(--ml-ink-muted)]">
            Type an Employee ID to fetch canonical name, designation,
            department, email, and role details directly from Darwin.
          </p>
        </div>

        <form noValidate onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="master-employee-id"
                className="text-xs font-semibold text-[var(--ml-ink)]"
              >
                Employee ID *
              </label>
              {employeeId ? (
                <button
                  type="button"
                  onClick={() => {
                    setEmployeeId('');
                    setDarwinProfile(null);
                    setLookupStatus('idle');
                    setLookupMessage('');
                    setEmployeeRole('');
                    roleWasEditedRef.current = false;
                    setFieldErrors({});
                    document.getElementById('master-employee-id')?.focus();
                  }}
                  className="master-mono cursor-pointer text-[11px] font-medium text-[var(--ml-ink-muted)] underline-offset-2 hover:text-[var(--ml-ink)] hover:underline"
                >
                  Clear
                </button>
              ) : null}
            </div>
            <div className="flex gap-2">
              <input
                id="master-employee-id"
                type="text"
                required
                maxLength={50}
                value={employeeId}
                aria-invalid={Boolean(fieldErrors.employeeId)}
                aria-describedby={
                  fieldErrors.employeeId
                    ? 'master-employee-id-error'
                    : 'master-employee-darwin-status'
                }
                onChange={(event) => {
                  const nextValue = event.target.value;
                  setEmployeeId(nextValue);
                  roleWasEditedRef.current = false;
                  const nextFormatError = validateEmployeeCode(
                    nextValue.trim(),
                    'Employee ID',
                    50,
                  );
                  if (!nextValue.trim() || nextFormatError) {
                    activeAbortRef.current?.abort();
                    setDarwinProfile(null);
                    setLookupStatus('idle');
                    setLookupMessage('');
                    setEmployeeRole('');
                  } else {
                    setLookupStatus('loading');
                    setLookupMessage('');
                  }
                  if (fieldErrors.employeeId) {
                    setFieldErrors((current) => ({
                      ...current,
                      employeeId: validateEmployeeIdInput(nextValue),
                    }));
                  }
                }}
                onBlur={() => {
                  setFieldErrors((current) => ({
                    ...current,
                    employeeId: validateEmployeeIdInput(employeeId),
                  }));
                }}
                className={`master-mono h-11 min-w-0 flex-1 rounded-xl border bg-white px-3.5 text-base font-medium text-[var(--ml-ink)] outline-none transition-colors duration-150 sm:h-10 sm:text-sm ${
                  fieldErrors.employeeId
                    ? 'border-red-400 focus:border-red-600 focus:ring-2 focus:ring-red-100'
                    : 'border-[var(--ml-rule)] focus:border-[var(--ml-navy)] focus:ring-2 focus:ring-[#1e3a5f]/15'
                }`}
                placeholder="90012026"
              />
              <button
                type="button"
                disabled={
                  !employeeId.trim() ||
                  Boolean(validateEmployeeCode(employeeId, 'Employee ID', 50)) ||
                  lookupStatus === 'loading'
                }
                onClick={() => void runDarwinLookup(employeeId, true)}
                className="h-11 shrink-0 cursor-pointer rounded-xl border border-[var(--ml-rule)] bg-[var(--ml-paper)] px-3.5 text-xs font-semibold text-[#1e3a5f] transition-colors hover:border-[#1e3a5f] hover:bg-white disabled:cursor-not-allowed disabled:opacity-50 sm:h-10"
              >
                {lookupStatus === 'loading' ? 'Fetching...' : 'Lookup'}
              </button>
            </div>
            <FieldError
              id="master-employee-id-error"
              message={fieldErrors.employeeId}
            />
          </div>

          {/* Live Darwin HRIS Dossier */}
          <div
            id="master-employee-darwin-status"
            aria-live="polite"
            className={`rounded-xl border p-4 transition-colors ${
              lookupStatus === 'found'
                ? isDuplicateEmployee
                  ? 'border-amber-300 bg-amber-50'
                  : 'border-emerald-200 bg-emerald-50/75'
                : lookupStatus === 'not-found'
                  ? 'border-red-200 bg-red-50/75'
                  : 'border-dashed border-[var(--ml-rule-strong)] bg-[var(--ml-paper-soft)]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="master-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--ml-ink-muted)]">
                Darwin Employee Dossier
              </span>
              {lookupStatus === 'loading' ? (
                <span className="master-mono inline-flex items-center gap-1.5 text-[11px] font-medium text-[#1e3a5f]">
                  <span
                    className="h-2 w-2 animate-pulse rounded-full bg-[#2d5a8c]"
                    aria-hidden="true"
                  />
                  Fetching from Darwin...
                </span>
              ) : lookupStatus === 'found' ? (
                <span
                  className={`master-mono rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                    isDuplicateEmployee
                      ? 'bg-amber-100 text-amber-900'
                      : 'bg-emerald-100 text-emerald-900'
                  }`}
                >
                  {isDuplicateEmployee ? 'Already Registered' : 'Darwin Verified'}
                </span>
              ) : lookupStatus === 'not-found' ? (
                <span className="master-mono rounded-md bg-red-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-red-800">
                  Not Found
                </span>
              ) : (
                <span className="master-mono text-[10px] text-[var(--ml-ink-muted)]">
                  Awaiting ID
                </span>
              )}
            </div>

            {lookupStatus === 'found' && darwinProfile ? (
              <div className="mt-3 space-y-2.5">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="master-employee-name"
                      className="master-mono block text-[10px] font-semibold uppercase tracking-wider text-[var(--ml-ink-muted)]"
                    >
                      Employee Name (Darwin)
                    </label>
                    <input
                      id="master-employee-name"
                      type="text"
                      readOnly
                      value={darwinProfile.EmployeeName ?? ''}
                      className="mt-1 h-9 w-full rounded-lg border border-black/10 bg-white/90 px-2.5 text-sm font-semibold text-slate-900 outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="master-employee-designation"
                      className="master-mono block text-[10px] font-semibold uppercase tracking-wider text-[var(--ml-ink-muted)]"
                    >
                      Designation
                    </label>
                    <input
                      id="master-employee-designation"
                      type="text"
                      readOnly
                      value={darwinProfile.Designation ?? 'Not specified'}
                      className="mt-1 h-9 w-full rounded-lg border border-black/10 bg-white/90 px-2.5 text-xs font-medium text-slate-900 outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="master-employee-department"
                      className="master-mono block text-[10px] font-semibold uppercase tracking-wider text-[var(--ml-ink-muted)]"
                    >
                      Department
                    </label>
                    <input
                      id="master-employee-department"
                      type="text"
                      readOnly
                      value={darwinProfile.Department ?? 'Not specified'}
                      className="mt-1 h-9 w-full rounded-lg border border-black/10 bg-white/90 px-2.5 text-xs font-medium text-slate-900 outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="master-employee-email"
                      className="master-mono block text-[10px] font-semibold uppercase tracking-wider text-[var(--ml-ink-muted)]"
                    >
                      Corporate Email
                    </label>
                    <input
                      id="master-employee-email"
                      type="text"
                      readOnly
                      value={darwinProfile.Email ?? 'Not available'}
                      className="master-mono mt-1 h-9 w-full rounded-lg border border-black/10 bg-white/90 px-2.5 text-xs text-slate-900 outline-none"
                    />
                  </div>
                </div>

                {darwinProfile.SamRoles.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="master-mono text-[10px] uppercase tracking-wider text-[var(--ml-ink-muted)]">
                      SAM Auth:
                    </span>
                    {darwinProfile.SamRoles.map((role) => (
                      <span
                        key={role}
                        className="master-mono rounded-md border border-[#1e3a5f]/25 bg-[#1e3a5f]/8 px-2 py-0.5 text-[11px] font-semibold text-[#1e3a5f]"
                      >
                        {role}
                      </span>
                    ))}
                  </div>
                ) : null}

                {isDuplicateEmployee ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-300/70 pt-2.5 text-xs text-amber-900">
                    <span>
                      Already active in Employee Master
                      {darwinProfile.ExistingRole
                        ? ` (${darwinProfile.ExistingRole})`
                        : ''}
                      .
                    </span>
                    <button
                      type="button"
                      onClick={() => setSearchQuery(darwinProfile.EmployeeID)}
                      className="master-mono cursor-pointer text-[11px] font-semibold underline underline-offset-2"
                    >
                      Locate in directory
                    </button>
                  </div>
                ) : null}
              </div>
            ) : lookupStatus === 'not-found' ? (
              <p className="mt-2 text-xs text-red-800">
                {lookupMessage ||
                  'No matching record found in Darwin Employee Master.'}
              </p>
            ) : (
              <p className="mt-2 text-xs text-[var(--ml-ink-muted)]">
                Write an Employee ID above to automatically populate Name,
                Designation, Department, Email, and Role from Darwin.
              </p>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="master-employee-role"
                className="text-xs font-semibold text-[var(--ml-ink)]"
              >
                Master Role
              </label>
              <span className="master-mono text-[11px] text-[var(--ml-ink-muted)]">
                Auto-filled · Editable
              </span>
            </div>
            <input
              id="master-employee-role"
              type="text"
              maxLength={50}
              value={employeeRole}
              aria-invalid={Boolean(fieldErrors.employeeRole)}
              aria-describedby={
                fieldErrors.employeeRole
                  ? 'master-employee-role-error'
                  : undefined
              }
              onChange={(event) => {
                const nextValue = event.target.value.toUpperCase();
                roleWasEditedRef.current = true;
                setEmployeeRole(nextValue);
                if (fieldErrors.employeeRole) {
                  setFieldErrors((current) => ({
                    ...current,
                    employeeRole: validateRoleInput(nextValue),
                  }));
                }
              }}
              onBlur={() =>
                setFieldErrors((current) => ({
                  ...current,
                  employeeRole: validateRoleInput(employeeRole),
                }))
              }
              className={`h-11 w-full rounded-xl border bg-white px-3.5 text-base uppercase text-[var(--ml-ink)] outline-none transition-colors duration-150 placeholder:normal-case sm:h-10 sm:text-sm ${
                fieldErrors.employeeRole
                  ? 'border-red-400 focus:border-red-600 focus:ring-2 focus:ring-red-100'
                  : 'border-[var(--ml-rule)] focus:border-[#1e3a5f] focus:ring-2 focus:ring-[#1e3a5f]/15'
              }`}
              placeholder="Auto-filled from Darwin / SAM Auth"
            />
            <FieldError
              id="master-employee-role-error"
              message={fieldErrors.employeeRole}
            />
          </div>

          <button
            type="submit"
            disabled={
              isSaving ||
              isLoadingMasters ||
              lookupStatus === 'loading' ||
              lookupStatus === 'not-found' ||
              isDuplicateEmployee
            }
            aria-busy={isSaving}
            className="inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-xl bg-gradient-to-b from-[#254773] to-[#193252] px-4 text-xs font-semibold tracking-wide text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all duration-150 hover:from-[#1f3d63] hover:to-[#13263f] disabled:cursor-not-allowed disabled:from-transparent disabled:to-transparent disabled:bg-slate-300 disabled:text-slate-600 disabled:shadow-none sm:h-10"
          >
            {isSaving ? 'Registering Employee...' : 'Register Employee'}
          </button>
        </form>
      </section>

      {/* Right Rail — Darwin-Enriched Employee Directory */}
      <section className="min-w-0 overflow-hidden rounded-2xl border border-[var(--ml-rule)] bg-gradient-to-b from-white to-[#fafcfe] shadow-xs">
        <div className="flex flex-col gap-3 border-b border-[var(--ml-rule)] bg-gradient-to-b from-white to-[#f6f8fc] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="master-display text-base font-semibold text-[var(--ml-ink)]">
                Sign-Off Employee Directory
              </h3>
              <span className="master-mono rounded-md border border-[var(--ml-rule)] bg-[var(--ml-recessed)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#1e3a5f]">
                {filteredEmployees.length}
                {searchQuery.trim() ? ` / ${employees.length}` : ''}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[var(--ml-ink-muted)]">
              Active SAM employees enriched with live Darwin designation &
              department metadata
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <label htmlFor="master-employee-search" className="sr-only">
              Search employees
            </label>
            <input
              id="master-employee-search"
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search ID, name, dept..."
              className="h-10 w-full rounded-xl border border-[var(--ml-rule)] bg-[var(--ml-paper)] px-3 text-sm text-[var(--ml-ink)] outline-none transition-colors placeholder:text-[var(--ml-ink-subtle)] focus:border-[#1e3a5f] focus:bg-white focus:ring-2 focus:ring-[#1e3a5f]/15 sm:h-9 sm:text-xs"
            />
          </div>
        </div>

        {/* Mobile Card Stack */}
        <div className="divide-y divide-[var(--ml-rule)] md:hidden">
          {isLoadingMasters && employees.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-[var(--ml-ink-muted)]">
              Loading employees...
            </div>
          ) : filteredEmployees.length > 0 ? (
            filteredEmployees.map((employee) => (
              <article key={employee.EmployeeID} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="master-mono text-xs font-semibold text-[#1e3a5f]">
                      {employee.EmployeeID}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-[var(--ml-ink)]">
                      {employee.EmployeeName ?? '-'}
                    </p>
                  </div>
                  <span className="master-mono shrink-0 rounded-md border border-[var(--ml-rule)] bg-[var(--ml-recessed)] px-2 py-0.5 text-[11px] font-medium text-[var(--ml-ink)]">
                    {employee.Role ?? '-'}
                  </span>
                </div>

                <dl className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--ml-rule-soft)] bg-[var(--ml-paper-soft)] p-2.5 text-xs">
                  <div>
                    <dt className="master-mono text-[10px] uppercase tracking-wider text-[var(--ml-ink-muted)]">
                      Designation
                    </dt>
                    <dd className="mt-0.5 font-medium text-[var(--ml-ink)]">
                      {employee.Designation ?? '-'}
                    </dd>
                  </div>
                  <div>
                    <dt className="master-mono text-[10px] uppercase tracking-wider text-[var(--ml-ink-muted)]">
                      Department
                    </dt>
                    <dd className="mt-0.5 font-medium text-[var(--ml-ink)]">
                      {employee.Department ?? '-'}
                    </dd>
                  </div>
                </dl>

                {isAdmin ? (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onRequestEdit({
                          type: 'employee',
                          id: employee.EmployeeID,
                          label: 'Master Role',
                          employeeName: employee.EmployeeName,
                          value: employee.Role ?? '',
                          maxLength: 50,
                        })
                      }
                      className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-lg border border-[var(--ml-rule)] bg-white px-3 text-xs font-semibold text-[var(--ml-ink)] transition-colors hover:border-[#1e3a5f] hover:text-[#1e3a5f]"
                    >
                      Edit Role
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onRequestDeactivate({
                          type: 'employee',
                          id: employee.EmployeeID,
                          title: employee.EmployeeName || employee.EmployeeID,
                          subtitle: employee.EmployeeID,
                        })
                      }
                      className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-lg border border-red-200 bg-red-50/70 px-3 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100"
                    >
                      Deactivate
                    </button>
                  </div>
                ) : null}
              </article>
            ))
          ) : (
            <div className="px-5 py-10 text-center text-xs text-[var(--ml-ink-muted)]">
              {searchQuery.trim()
                ? 'No employees match your filter.'
                : 'No active employees found.'}
            </div>
          )}
        </div>

        {/* Desktop Ledger Table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead className="master-mono border-b border-[var(--ml-rule)] bg-gradient-to-b from-[#f5f7fb] to-[#ecf0f6] text-[11px] font-semibold uppercase tracking-wider text-[var(--ml-ink-muted)]">
              <tr>
                <th scope="col" className="px-5 py-3">
                  Employee ID
                </th>
                <th scope="col" className="px-5 py-3">
                  Employee Name
                </th>
                <th scope="col" className="px-5 py-3">
                  Designation
                </th>
                <th scope="col" className="px-5 py-3">
                  Department
                </th>
                <th scope="col" className="px-5 py-3">
                  Master Role
                </th>
                {isAdmin ? (
                  <th scope="col" className="px-5 py-3 text-right">
                    Actions
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ml-rule-soft)]">
              {isLoadingMasters && employees.length === 0 ? (
                <tr>
                  <td
                    colSpan={isAdmin ? 6 : 5}
                    className="px-5 py-10 text-center text-xs text-[var(--ml-ink-muted)]"
                  >
                    Loading employees...
                  </td>
                </tr>
              ) : filteredEmployees.length > 0 ? (
                filteredEmployees.map((employee) => (
                  <tr
                    key={employee.EmployeeID}
                    className="transition-colors duration-150 hover:bg-[var(--ml-paper-soft)]"
                  >
                    <td className="master-mono px-5 py-3.5 text-xs font-semibold text-[#1e3a5f]">
                      {employee.EmployeeID}
                    </td>
                    <td className="px-5 py-3.5 text-sm font-medium text-[var(--ml-ink)]">
                      {employee.EmployeeName ?? '-'}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[var(--ml-ink-muted)]">
                      {employee.Designation ?? '-'}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[var(--ml-ink-muted)]">
                      {employee.Department ?? '-'}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="master-mono inline-flex items-center rounded-md border border-[var(--ml-rule)] bg-[var(--ml-recessed)] px-2 py-0.5 text-[11px] font-medium text-[var(--ml-ink)]">
                        {employee.Role ?? '-'}
                      </span>
                    </td>
                    {isAdmin ? (
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onRequestEdit({
                                type: 'employee',
                                id: employee.EmployeeID,
                                label: 'Master Role',
                                employeeName: employee.EmployeeName,
                                value: employee.Role ?? '',
                                maxLength: 50,
                              })
                            }
                            className="h-8 cursor-pointer rounded-lg border border-[var(--ml-rule)] bg-white px-2.5 text-xs font-medium text-[var(--ml-ink)] transition-colors hover:border-[#1e3a5f] hover:text-[#1e3a5f]"
                          >
                            Edit Role
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onRequestDeactivate({
                                type: 'employee',
                                id: employee.EmployeeID,
                                title:
                                  employee.EmployeeName || employee.EmployeeID,
                                subtitle: employee.EmployeeID,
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
                ))
              ) : (
                <tr>
                  <td
                    colSpan={isAdmin ? 6 : 5}
                    className="px-5 py-10 text-center text-xs text-[var(--ml-ink-muted)]"
                  >
                    {searchQuery.trim()
                      ? 'No employees match your filter.'
                      : 'No active employees found.'}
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
