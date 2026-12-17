'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import AlertBanner from '../components/AlertBanner';
import AppShell from '../components/AppShell';
import FieldError from '../components/FieldError';
import {
  FieldErrors,
  hasFieldErrors,
  validateEmployeeCode,
} from '../lib/formValidation';
import { hasRole } from '@/lib/roles';

interface Notification {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

type AdminEmployee = {
  EmployeeCode: string;
  EmployeeName: string | null;
  Designation: string | null;
  Department: string | null;
  FunctionID: number | null;
  FunctionName: string | null;
  ReportingEmployeeCode: string | null;
  ReportingEmployeeName: string | null;
  ReportingField: string | null;
  UpdatedBy: string | null;
  UpdatedDate: string | null;
};

type FunctionOption = {
  FunctionID: number;
  FunctionName: string | null;
};

type AdminPortalResponse = {
  success?: boolean;
  message?: string;
  employee?: AdminEmployee;
  lookupEmployee?: AdminEmployee;
  employees?: AdminEmployee[];
  functions?: FunctionOption[];
  emailSent?: boolean;
};

const emptyEmployee: AdminEmployee = {
  EmployeeCode: '',
  EmployeeName: '',
  Designation: '',
  Department: '',
  FunctionID: null,
  FunctionName: '',
  ReportingEmployeeCode: '',
  ReportingEmployeeName: '',
  ReportingField: '',
  UpdatedBy: '',
  UpdatedDate: '',
};

type SearchField = 'employeeCode';
type AssignmentField = 'functionId' | 'reportingEmployeeCode';
type ReportingLookupStatus = 'idle' | 'loading' | 'found' | 'not-found';

function validateReportingOfficerInput(
  value: string,
  targetEmployeeCode: string,
): string | undefined {
  const codeError = validateEmployeeCode(
    value,
    'Reporting employee code',
    20,
  );
  if (codeError) return codeError;
  if (
    targetEmployeeCode.trim() &&
    value.trim().toUpperCase() === targetEmployeeCode.trim().toUpperCase()
  ) {
    return 'Employee cannot be assigned as their own reporting officer.';
  }
  return undefined;
}

export default function AdminPortalPage() {
  const { data: session } = useSession();
  const canAccessAdmin = hasRole(session?.user?.roles, 'Admin');

  const [employees, setEmployees] = useState<AdminEmployee[]>([]);
  const [functions, setFunctions] = useState<FunctionOption[]>([]);
  const [selectedEmployee, setSelectedEmployee] =
    useState<AdminEmployee>(emptyEmployee);
  const [editingEmployeeCode, setEditingEmployeeCode] = useState<string | null>(
    null,
  );
  const [employeeCode, setEmployeeCode] = useState('');
  const [functionId, setFunctionId] = useState('');
  const [reportingEmployeeCode, setReportingEmployeeCode] = useState('');
  const [reportingEmployeeName, setReportingEmployeeName] = useState('');
  const [reportingLookupStatus, setReportingLookupStatus] =
    useState<ReportingLookupStatus>('idle');
  const [isFetchingReporting, setIsFetchingReporting] = useState(false);
  const [searchErrors, setSearchErrors] = useState<FieldErrors<SearchField>>(
    {},
  );
  const [formErrors, setFormErrors] = useState<FieldErrors<AssignmentField>>(
    {},
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isSearching, setIsSearching] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [pendingDeactivate, setPendingDeactivate] =
    useState<AdminEmployee | null>(null);
  const [isDeactivating, setIsDeactivating] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const formCardRef = useRef<HTMLElement | null>(null);

  const removeNotification = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const addNotification = useCallback(
    (type: 'success' | 'error' | 'info', nextMessage: string) => {
      const id =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      setNotifications((prev) => [...prev, { id, type, message: nextMessage }]);
    },
    [],
  );

  const applyPortalData = useCallback((data: AdminPortalResponse) => {
    setEmployees(data.employees ?? []);
    setFunctions(data.functions ?? []);
    setFunctionId(
      (current) => current || String(data.functions?.[0]?.FunctionID ?? ''),
    );
  }, []);

  const fetchAdminPortalData = useCallback(async () => {
    const response = await fetch('/api/admin-portal');
    const data = (await response.json()) as AdminPortalResponse;

    if (!response.ok) {
      throw new Error(data.message ?? 'Unable to load admin portal data.');
    }

    return data;
  }, []);

  const loadEmployees = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const data = await fetchAdminPortalData();
      applyPortalData(data);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Unable to load admin portal data.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [applyPortalData, fetchAdminPortalData]);

  useEffect(() => {
    if (!canAccessAdmin) {
      return;
    }

    let cancelled = false;

    fetchAdminPortalData()
      .then((data) => {
        if (!cancelled) {
          applyPortalData(data);
        }
      })
      .catch((loadError) => {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Unable to load admin portal data.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [applyPortalData, canAccessAdmin, fetchAdminPortalData]);

  const resolveReportingOfficer = useCallback(
    async (code: string): Promise<{ found: boolean; name: string }> => {
      const response = await fetch(
        `/api/admin-portal?lookupEmployeeId=${encodeURIComponent(code)}`,
      );
      const data = (await response.json()) as AdminPortalResponse;
      if (!response.ok || !data.employee) {
        return { found: false, name: '' };
      }

      const foundName =
        data.employee.EmployeeName?.trim() || data.employee.EmployeeCode;
      return {
        found: true,
        name: foundName,
      };
    },
    [],
  );

  const resetFormState = useCallback(
    (defaultFunctionId?: string) => {
      setEditingEmployeeCode(null);
      setSelectedEmployee(emptyEmployee);
      setEmployeeCode('');
      setFunctionId(
        defaultFunctionId ?? String(functions[0]?.FunctionID ?? ''),
      );
      setReportingEmployeeCode('');
      setReportingEmployeeName('');
      setReportingLookupStatus('idle');
      setSearchErrors({});
      setFormErrors({});
    },
    [functions],
  );

  useEffect(() => {
    const trimmedReportingCode = reportingEmployeeCode.trim();

    if (!canAccessAdmin || !trimmedReportingCode) {
      return;
    }

    let cancelled = false;
    const lookupTimer = window.setTimeout(() => {
      resolveReportingOfficer(trimmedReportingCode)
        .then((result) => {
          if (!cancelled) {
            setReportingEmployeeName(result.name);
            setReportingLookupStatus(result.found ? 'found' : 'not-found');
          }
        })
        .catch(() => {
          if (!cancelled) {
            setReportingEmployeeName('');
            setReportingLookupStatus('not-found');
          }
        });
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(lookupTimer);
    };
  }, [canAccessAdmin, reportingEmployeeCode, resolveReportingOfficer]);

  const handleFetchReportingOfficer = async () => {
    const codeError = validateReportingOfficerInput(
      reportingEmployeeCode,
      selectedEmployee.EmployeeCode,
    );
    if (codeError) {
      setFormErrors((current) => ({
        ...current,
        reportingEmployeeCode: codeError,
      }));
      document.getElementById('admin-reporting-code')?.focus();
      return;
    }

    setIsFetchingReporting(true);
    setReportingLookupStatus('loading');
    setFormErrors((current) => ({
      ...current,
      reportingEmployeeCode: undefined,
    }));

    try {
      const result = await resolveReportingOfficer(
        reportingEmployeeCode.trim(),
      );
      setReportingEmployeeName(result.name);
      setReportingLookupStatus(result.found ? 'found' : 'not-found');

      if (!result.found) {
        setFormErrors((current) => ({
          ...current,
          reportingEmployeeCode:
            'Reporting employee code was not found in Darwin employee master.',
        }));
      }
    } catch {
      setReportingEmployeeName('');
      setReportingLookupStatus('not-found');
      setFormErrors((current) => ({
        ...current,
        reportingEmployeeCode: 'Could not look up reporting officer right now.',
      }));
    } finally {
      setIsFetchingReporting(false);
    }
  };

  const handleStartEdit = (employee: AdminEmployee) => {
    setError('');
    setMessage('');
    setEditingEmployeeCode(employee.EmployeeCode);
    setEmployeeCode(employee.EmployeeCode);
    setSelectedEmployee(employee);
    setFunctionId(
      employee.FunctionID
        ? String(employee.FunctionID)
        : String(functions[0]?.FunctionID ?? ''),
    );
    const currentReportingCode = employee.ReportingEmployeeCode ?? '';
    const currentReportingName = employee.ReportingEmployeeName ?? '';
    setReportingEmployeeCode(currentReportingCode);
    setReportingEmployeeName(currentReportingName);
    setReportingLookupStatus(
      currentReportingName
        ? 'found'
        : currentReportingCode
          ? 'not-found'
          : 'idle',
    );
    setSearchErrors({});
    setFormErrors({});

    formCardRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
    });
    window.requestAnimationFrame(() => {
      document.getElementById('admin-reporting-code')?.focus();
    });
  };

  const handleConfirmDeactivate = async () => {
    if (!pendingDeactivate) {
      return;
    }

    setIsDeactivating(true);
    setError('');
    setMessage('');

    try {
      const response = await fetch(
        `/api/admin-portal?employeeId=${encodeURIComponent(
          pendingDeactivate.EmployeeCode,
        )}`,
        {
          method: 'DELETE',
        },
      );
      const data = (await response.json()) as AdminPortalResponse;

      if (!response.ok) {
        setError(data.message ?? 'Unable to deactivate reporting assignment.');
        addNotification(
          'error',
          data.message ?? 'Unable to deactivate reporting assignment.',
        );
        return;
      }

      const deactivatedCode = pendingDeactivate.EmployeeCode;
      const successMessage =
        data.message ??
        `Reporting assignment for ${deactivatedCode} has been deactivated.`;
      setPendingDeactivate(null);
      setMessage(successMessage);
      addNotification('success', successMessage);

      if (
        selectedEmployee.EmployeeCode.trim().toUpperCase() ===
        deactivatedCode.trim().toUpperCase()
      ) {
        resetFormState();
      }

      await loadEmployees();
    } catch {
      setError('Could not reach the admin portal service.');
    } finally {
      setIsDeactivating(false);
    }
  };

  const handleSearch = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');

    const codeError = validateEmployeeCode(employeeCode, 'Employee code', 20);
    setSearchErrors({ employeeCode: codeError });

    if (codeError) {
      document.getElementById('admin-employee-code')?.focus();
      return;
    }

    const trimmedEmployeeCode = employeeCode.trim();
    setIsSearching(true);

    try {
      const response = await fetch(
        `/api/admin-portal?employeeId=${encodeURIComponent(trimmedEmployeeCode)}`,
      );
      const data = (await response.json()) as AdminPortalResponse;

      if (!response.ok || !data.employee) {
        setEditingEmployeeCode(null);
        setSelectedEmployee(emptyEmployee);
        setFunctionId(String(data.functions?.[0]?.FunctionID ?? ''));
        setReportingEmployeeCode('');
        setReportingEmployeeName('');
        setReportingLookupStatus('idle');
        setFormErrors({});
        setError(data.message ?? 'Employee code was not found.');
        return;
      }

      const nextFunctions = data.functions ?? functions;
      setFunctions(nextFunctions);
      setEditingEmployeeCode(null);
      setSelectedEmployee(data.employee);
      setFunctionId(
        data.employee.FunctionID
          ? String(data.employee.FunctionID)
          : String(nextFunctions[0]?.FunctionID ?? ''),
      );
      const loadedReportingCode = data.employee.ReportingEmployeeCode ?? '';
      const loadedReportingName = data.employee.ReportingEmployeeName ?? '';
      setReportingEmployeeCode(loadedReportingCode);
      setReportingEmployeeName(loadedReportingName);
      setReportingLookupStatus(
        loadedReportingName
          ? 'found'
          : loadedReportingCode
            ? 'not-found'
            : 'idle',
      );
      setFormErrors({});
    } catch {
      setError('Could not reach the admin portal service.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');

    if (!selectedEmployee.EmployeeCode) {
      setError('Load a valid employee from Darwin before saving.');
      document.getElementById('admin-employee-code')?.focus();
      return;
    }

    const nextErrors: FieldErrors<AssignmentField> = {
      functionId: !functionId ? 'Function is required.' : undefined,
      reportingEmployeeCode: validateReportingOfficerInput(
        reportingEmployeeCode,
        selectedEmployee.EmployeeCode,
      ),
    };
    setFormErrors(nextErrors);

    if (hasFieldErrors(nextErrors)) {
      const firstInvalid = nextErrors.functionId
        ? 'admin-function-id'
        : 'admin-reporting-code';
      document.getElementById(firstInvalid)?.focus();
      return;
    }

    setIsSaving(true);

    try {
      const trimmedReportingCode = reportingEmployeeCode.trim();
      let resolvedReportingName = reportingEmployeeName;

      if (reportingLookupStatus !== 'found') {
        setReportingLookupStatus('loading');
        const lookup = await resolveReportingOfficer(trimmedReportingCode);
        if (!lookup.found) {
          setReportingEmployeeName('');
          setReportingLookupStatus('not-found');
          setFormErrors((current) => ({
            ...current,
            reportingEmployeeCode:
              'Reporting employee code was not found in Darwin employee master.',
          }));
          document.getElementById('admin-reporting-code')?.focus();
          return;
        }
        resolvedReportingName = lookup.name;
        setReportingEmployeeName(lookup.name);
        setReportingLookupStatus('found');
      }

      const response = await fetch('/api/admin-portal', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          employeeId: selectedEmployee.EmployeeCode,
          functionId,
          reportingEmployeeCode: trimmedReportingCode,
        }),
      });
      const data = (await response.json()) as AdminPortalResponse;

      if (!response.ok) {
        setError(data.message ?? 'Unable to save reporting field.');
        return;
      }

      setMessage(data.message ?? 'Reporting field saved successfully.');
      if (editingEmployeeCode) {
        resetFormState();
      } else {
        setSelectedEmployee((current) => ({
          ...current,
          FunctionID: Number(functionId),
          FunctionName:
            functions.find((item) => String(item.FunctionID) === functionId)
              ?.FunctionName ?? current.FunctionName,
          ReportingEmployeeCode: trimmedReportingCode,
          ReportingEmployeeName: resolvedReportingName,
          ReportingField: trimmedReportingCode,
        }));
      }
      await loadEmployees();

      if (data.emailSent !== undefined) {
        addNotification(
          data.emailSent ? 'success' : 'info',
          data.message ||
            (data.emailSent
              ? 'Email sent successfully!'
              : 'Reporting field saved (email not sent)'),
        );
      }
    } catch {
      setError('Could not reach the admin portal service.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AppShell pageTitle="Admin Portal">
      {(user) => (
        <>
          {hasRole(user.roles, 'Admin') ? (
            <section className="w-full px-4 py-6 sm:px-6 lg:px-8">
              <div className="mb-6 flex flex-col gap-3 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
                    Admin Portal
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Look up employees from Darwin and assign their active
                    function and reporting officer.
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-xs">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Assigned Records
                  </p>
                  <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900">
                    {employees.length}
                  </p>
                </div>
              </div>

              <AlertBanner tone="error" message={error} />
              <AlertBanner tone="success" message={message} />

              <div className="grid gap-6 xl:grid-cols-[400px_minmax(0,1fr)]">
                <section
                  ref={formCardRef}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <h3 className="text-sm font-semibold text-slate-900">
                      {editingEmployeeCode
                        ? 'Edit Reporting Assignment'
                        : 'Reporting Officer Assignment'}
                    </h3>
                    {editingEmployeeCode ? (
                      <button
                        type="button"
                        onClick={() => resetFormState()}
                        className="cursor-pointer rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
                      >
                        Cancel
                      </button>
                    ) : null}
                  </div>

                  {editingEmployeeCode ? (
                    <div className="mb-4 rounded-lg border border-[#113831]/20 bg-[#113831]/5 px-3 py-2 text-xs text-[#113831]">
                      Editing employee{' '}
                      <span className="font-mono font-semibold">
                        {editingEmployeeCode}
                      </span>
                      . Update function or fetch a new reporting officer name
                      below.
                    </div>
                  ) : null}

                  <form noValidate onSubmit={handleSearch}>
                    <div>
                      <label
                        htmlFor="admin-employee-code"
                        className="mb-1.5 block text-xs font-medium text-slate-700"
                      >
                        Employee Code *
                      </label>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          id="admin-employee-code"
                          type="text"
                          required
                          maxLength={20}
                          readOnly={Boolean(editingEmployeeCode)}
                          value={employeeCode}
                          aria-invalid={Boolean(searchErrors.employeeCode)}
                          aria-describedby={
                            searchErrors.employeeCode
                              ? 'admin-employee-code-error'
                              : undefined
                          }
                          onChange={(event) => {
                            if (editingEmployeeCode) {
                              return;
                            }
                            const nextValue = event.target.value;
                            setEmployeeCode(nextValue);
                            if (searchErrors.employeeCode) {
                              setSearchErrors({
                                employeeCode: validateEmployeeCode(
                                  nextValue,
                                  'Employee code',
                                  20,
                                ),
                              });
                            }
                          }}
                          onBlur={() => {
                            if (!editingEmployeeCode) {
                              setSearchErrors({
                                employeeCode: validateEmployeeCode(
                                  employeeCode,
                                  'Employee code',
                                  20,
                                ),
                              });
                            }
                          }}
                          className={`h-11 min-w-0 flex-1 rounded-lg border px-3 font-mono text-base outline-none transition-colors duration-150 sm:h-10 sm:text-sm ${
                            editingEmployeeCode
                              ? 'border-slate-200 bg-slate-50/80 text-slate-600'
                              : searchErrors.employeeCode
                                ? 'border-red-300 bg-white text-slate-900 focus:border-red-500 focus:ring-2 focus:ring-red-100'
                                : 'border-slate-200 bg-white text-slate-900 focus:border-[#113831] focus:ring-2 focus:ring-[#113831]/15'
                          }`}
                          placeholder="90012026"
                        />
                        {!editingEmployeeCode ? (
                          <button
                            type="submit"
                            disabled={isSearching}
                            aria-busy={isSearching}
                            className="h-11 shrink-0 cursor-pointer rounded-lg bg-[#113831] px-4 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#0c2924] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 sm:h-10"
                          >
                            {isSearching ? 'Loading...' : 'Load'}
                          </button>
                        ) : null}
                      </div>
                      <FieldError
                        id="admin-employee-code-error"
                        message={searchErrors.employeeCode}
                      />
                    </div>
                  </form>

                  <form
                    noValidate
                    onSubmit={handleSubmit}
                    className="mt-5 space-y-3.5"
                  >
                    <div>
                      <label
                        htmlFor="admin-employee-name"
                        className="mb-1.5 block text-xs font-medium text-slate-700"
                      >
                        Employee Name
                      </label>
                      <input
                        id="admin-employee-name"
                        type="text"
                        readOnly
                        value={selectedEmployee.EmployeeName ?? ''}
                        placeholder="Load an employee code above"
                        className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50/80 px-3 text-base text-slate-600 outline-none sm:h-10 sm:text-sm"
                      />
                    </div>

                    <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-1">
                      <div>
                        <label
                          htmlFor="admin-designation"
                          className="mb-1.5 block text-xs font-medium text-slate-700"
                        >
                          Designation
                        </label>
                        <input
                          id="admin-designation"
                          type="text"
                          readOnly
                          value={selectedEmployee.Designation ?? ''}
                          className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50/80 px-3 text-base text-slate-600 outline-none sm:h-10 sm:text-sm"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="admin-department"
                          className="mb-1.5 block text-xs font-medium text-slate-700"
                        >
                          Department
                        </label>
                        <input
                          id="admin-department"
                          type="text"
                          readOnly
                          value={selectedEmployee.Department ?? ''}
                          className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50/80 px-3 text-base text-slate-600 outline-none sm:h-10 sm:text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="admin-function-id"
                        className="mb-1.5 block text-xs font-medium text-slate-700"
                      >
                        Function *
                      </label>
                      <select
                        id="admin-function-id"
                        required
                        disabled={isLoading || functions.length === 0}
                        value={functionId}
                        aria-invalid={Boolean(formErrors.functionId)}
                        aria-describedby={
                          formErrors.functionId
                            ? 'admin-function-id-error'
                            : undefined
                        }
                        onChange={(event) => {
                          const nextValue = event.target.value;
                          setFunctionId(nextValue);
                          if (formErrors.functionId) {
                            setFormErrors((current) => ({
                              ...current,
                              functionId: !nextValue
                                ? 'Function is required.'
                                : undefined,
                            }));
                          }
                        }}
                        onBlur={() =>
                          setFormErrors((current) => ({
                            ...current,
                            functionId: !functionId
                              ? 'Function is required.'
                              : undefined,
                          }))
                        }
                        className={`h-11 w-full rounded-lg border bg-white px-3 text-base text-slate-900 outline-none transition-colors duration-150 disabled:bg-slate-50 disabled:text-slate-500 sm:h-10 sm:text-sm ${
                          formErrors.functionId
                            ? 'border-red-300 focus:border-red-500 focus:ring-2 focus:ring-red-100'
                            : 'border-slate-200 focus:border-[#113831] focus:ring-2 focus:ring-[#113831]/15'
                        }`}
                      >
                        <option value="">Select function</option>
                        {functions.map((item) => (
                          <option key={item.FunctionID} value={item.FunctionID}>
                            {item.FunctionName ?? item.FunctionID}
                          </option>
                        ))}
                      </select>
                      <FieldError
                        id="admin-function-id-error"
                        message={formErrors.functionId}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="admin-reporting-code"
                        className="mb-1.5 block text-xs font-medium text-slate-700"
                      >
                        Reporting Emp Code *
                      </label>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          id="admin-reporting-code"
                          type="text"
                          required
                          maxLength={20}
                          value={reportingEmployeeCode}
                          aria-invalid={Boolean(formErrors.reportingEmployeeCode)}
                          aria-describedby={
                            formErrors.reportingEmployeeCode
                              ? 'admin-reporting-code-error'
                              : 'admin-reporting-lookup-hint'
                          }
                          onChange={(event) => {
                            const nextValue = event.target.value;
                            setReportingEmployeeCode(nextValue);
                            setReportingEmployeeName('');
                            if (!nextValue.trim()) {
                              setReportingLookupStatus('idle');
                            } else {
                              setReportingLookupStatus('loading');
                            }
                            if (formErrors.reportingEmployeeCode) {
                              setFormErrors((current) => ({
                                ...current,
                                reportingEmployeeCode:
                                  validateReportingOfficerInput(
                                    nextValue,
                                    selectedEmployee.EmployeeCode,
                                  ),
                              }));
                            }
                          }}
                          onBlur={() =>
                            setFormErrors((current) => ({
                              ...current,
                              reportingEmployeeCode:
                                validateReportingOfficerInput(
                                  reportingEmployeeCode,
                                  selectedEmployee.EmployeeCode,
                                ),
                            }))
                          }
                          className={`h-11 min-w-0 flex-1 rounded-lg border bg-white px-3 font-mono text-base text-slate-900 outline-none transition-colors duration-150 sm:h-10 sm:text-sm ${
                            formErrors.reportingEmployeeCode
                              ? 'border-red-300 focus:border-red-500 focus:ring-2 focus:ring-red-100'
                              : 'border-slate-200 focus:border-[#113831] focus:ring-2 focus:ring-[#113831]/15'
                          }`}
                          placeholder="Enter reporting employee code"
                        />
                        <button
                          type="button"
                          onClick={() => void handleFetchReportingOfficer()}
                          disabled={
                            isFetchingReporting || !reportingEmployeeCode.trim()
                          }
                          aria-busy={isFetchingReporting}
                          className="h-11 shrink-0 cursor-pointer rounded-lg border border-slate-300 bg-slate-50 px-3.5 text-xs font-semibold text-slate-800 transition-colors duration-150 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 sm:h-10"
                        >
                          {isFetchingReporting ? 'Fetching...' : 'Fetch'}
                        </button>
                      </div>
                      <FieldError
                        id="admin-reporting-code-error"
                        message={formErrors.reportingEmployeeCode}
                      />
                      {!formErrors.reportingEmployeeCode ? (
                        <p
                          id="admin-reporting-lookup-hint"
                          className={`mt-1 text-xs ${
                            reportingLookupStatus === 'found'
                              ? 'text-emerald-700'
                              : reportingLookupStatus === 'not-found'
                                ? 'text-amber-700'
                                : 'text-slate-500'
                          }`}
                        >
                          {reportingLookupStatus === 'loading'
                            ? 'Looking up reporting manager in Darwin...'
                            : reportingLookupStatus === 'found'
                              ? 'Verified reporting manager.'
                              : reportingLookupStatus === 'not-found'
                                ? 'No matching Darwin employee found for this code.'
                                : 'Enter reporting code and fetch manager name.'}
                        </p>
                      ) : null}
                    </div>

                    <div>
                      <label
                        htmlFor="admin-reporting-name"
                        className="mb-1.5 block text-xs font-medium text-slate-700"
                      >
                        Reporting Manager Name
                      </label>
                      <input
                        id="admin-reporting-name"
                        type="text"
                        readOnly
                        value={reportingEmployeeName}
                        placeholder="Fetched from Darwin lookup"
                        className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50/80 px-3 text-base text-slate-600 outline-none sm:h-10 sm:text-sm"
                      />
                    </div>

                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={isSaving}
                        aria-busy={isSaving}
                        className="h-11 w-full cursor-pointer rounded-lg bg-[#113831] px-4 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#0c2924] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 sm:h-10"
                      >
                        {isSaving
                          ? 'Saving...'
                          : editingEmployeeCode
                            ? 'Update Reporting Officer'
                            : 'Save Reporting Officer'}
                      </button>
                    </div>
                  </form>
                </section>

                <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-5">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        Assigned Reporting Officers
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-600">
                        Latest Darwin employees with saved reporting assignments
                      </p>
                    </div>
                    <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-medium text-slate-600">
                      {isLoading ? 'Loading...' : 'Top 100'}
                    </span>
                  </div>

                  {/* Mobile / Tablet Card View */}
                  <div className="divide-y divide-slate-200 md:hidden">
                    {isLoading && employees.length === 0 ? (
                      <div className="px-4 py-8 text-center text-sm text-slate-500">
                        Loading Darwin employees...
                      </div>
                    ) : employees.length > 0 ? (
                      employees.map((employee) => (
                        <article
                          key={employee.EmployeeCode}
                          className="space-y-3 p-4"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-mono text-xs font-semibold text-[#113831]">
                                {employee.EmployeeCode}
                              </p>
                              <p className="mt-0.5 text-sm font-semibold text-slate-900">
                                {employee.EmployeeName ?? '-'}
                              </p>
                            </div>
                            <span className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700">
                              {employee.FunctionName ?? '-'}
                            </span>
                          </div>

                          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 text-xs">
                            <div>
                              <dt className="text-[11px] text-slate-500">
                                Designation
                              </dt>
                              <dd className="mt-0.5 font-medium text-slate-800">
                                {employee.Designation ?? '-'}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-[11px] text-slate-500">
                                Department
                              </dt>
                              <dd className="mt-0.5 font-medium text-slate-800">
                                {employee.Department ?? '-'}
                              </dd>
                            </div>
                            <div className="col-span-2">
                              <dt className="text-[11px] text-slate-500">
                                Reporting Officer
                              </dt>
                              <dd className="mt-0.5 text-slate-800">
                                <span className="font-mono font-semibold">
                                  {employee.ReportingEmployeeCode ?? '-'}
                                </span>{' '}
                                {employee.ReportingEmployeeName
                                  ? `— ${employee.ReportingEmployeeName}`
                                  : ''}
                              </dd>
                            </div>
                          </dl>

                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span>
                              Updated by{' '}
                              <span className="font-mono text-slate-700">
                                {employee.UpdatedBy ?? '-'}
                              </span>
                            </span>
                            <span className="font-mono tabular-nums">
                              {employee.UpdatedDate ?? '-'}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => handleStartEdit(employee)}
                              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-[#113831] hover:text-[#113831]"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeactivate(employee)}
                              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-lg border border-red-200 bg-red-50/50 px-3 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100"
                            >
                              Deactivate
                            </button>
                          </div>
                        </article>
                      ))
                    ) : (
                      <div className="px-4 py-8 text-center text-sm text-slate-500">
                        No Darwin employees found.
                      </div>
                    )}
                  </div>

                  {/* Desktop Table View */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full min-w-[1160px] border-collapse text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-medium uppercase tracking-wider text-slate-600">
                        <tr>
                          <th scope="col" className="px-4 py-3">
                            Employee Code
                          </th>
                          <th scope="col" className="px-4 py-3">
                            Employee Name
                          </th>
                          <th scope="col" className="px-4 py-3">
                            Designation
                          </th>
                          <th scope="col" className="px-4 py-3">
                            Department
                          </th>
                          <th scope="col" className="px-4 py-3">
                            Function
                          </th>
                          <th scope="col" className="px-4 py-3">
                            Reporting Code
                          </th>
                          <th scope="col" className="px-4 py-3">
                            Reporting Name
                          </th>
                          <th scope="col" className="px-4 py-3">
                            Updated By
                          </th>
                          <th scope="col" className="px-4 py-3">
                            Updated Date
                          </th>
                          <th scope="col" className="px-4 py-3 text-right">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {isLoading && employees.length === 0 ? (
                          <tr>
                            <td
                              colSpan={10}
                              className="px-4 py-8 text-center text-sm text-slate-500"
                            >
                              Loading Darwin employees...
                            </td>
                          </tr>
                        ) : employees.length > 0 ? (
                          employees.map((employee) => {
                            const isBeingEdited =
                              editingEmployeeCode?.toUpperCase() ===
                              employee.EmployeeCode.toUpperCase();

                            return (
                              <tr
                                key={employee.EmployeeCode}
                                className={`transition-colors duration-150 ${
                                  isBeingEdited
                                    ? 'bg-[#113831]/5'
                                    : 'hover:bg-slate-50/75'
                                }`}
                              >
                                <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                                  {employee.EmployeeCode}
                                </td>
                                <td className="px-4 py-3 text-xs font-medium text-slate-800">
                                  {employee.EmployeeName ?? '-'}
                                </td>
                                <td className="px-4 py-3 text-xs text-slate-600">
                                  {employee.Designation ?? '-'}
                                </td>
                                <td className="px-4 py-3 text-xs text-slate-600">
                                  {employee.Department ?? '-'}
                                </td>
                                <td className="px-4 py-3 text-xs text-slate-700">
                                  {employee.FunctionName ?? '-'}
                                </td>
                                <td className="px-4 py-3 font-mono text-xs text-slate-700">
                                  {employee.ReportingEmployeeCode ?? '-'}
                                </td>
                                <td className="px-4 py-3 text-xs text-slate-700">
                                  {employee.ReportingEmployeeName ?? '-'}
                                </td>
                                <td className="px-4 py-3 font-mono text-xs text-slate-600">
                                  {employee.UpdatedBy ?? '-'}
                                </td>
                                <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-600">
                                  {employee.UpdatedDate ?? '-'}
                                </td>
                                <td className="px-4 py-3 text-right">
                                  <div className="inline-flex items-center justify-end gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleStartEdit(employee)}
                                      className="h-8 cursor-pointer rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-[#113831] hover:text-[#113831]"
                                    >
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPendingDeactivate(employee)
                                      }
                                      className="h-8 cursor-pointer rounded-md border border-red-200 bg-red-50/60 px-2.5 text-xs font-medium text-red-700 transition-colors hover:bg-red-100"
                                    >
                                      Deactivate
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        ) : (
                          <tr>
                            <td
                              colSpan={10}
                              className="px-4 py-8 text-center text-sm text-slate-500"
                            >
                              No Darwin employees found.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            </section>
          ) : (
            <section className="w-full px-4 py-6 sm:px-6 lg:px-8">
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-medium text-red-800"
              >
                Admin access is required to open Admin Portal.
              </div>
            </section>
          )}

          <ConfirmDeactivateModal
            employee={pendingDeactivate}
            isDeactivating={isDeactivating}
            onCancel={() => {
              if (!isDeactivating) {
                setPendingDeactivate(null);
              }
            }}
            onConfirm={() => void handleConfirmDeactivate()}
          />

          <div
            aria-live="polite"
            className="fixed bottom-4 left-4 right-4 z-50 flex flex-col gap-2 sm:left-auto sm:right-4"
          >
            {notifications.map((notification) => (
              <NotificationToast
                key={notification.id}
                notification={notification}
                onClose={() => removeNotification(notification.id)}
              />
            ))}
          </div>
        </>
      )}
    </AppShell>
  );
}

function ConfirmDeactivateModal({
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 px-4 backdrop-blur-[2px]"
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
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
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
            className="h-11 cursor-pointer rounded-lg bg-red-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-red-300 sm:h-9"
          >
            {isDeactivating ? 'Deactivating...' : 'Deactivate'}
          </button>
        </div>
      </div>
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

  const getStyles = () => {
    switch (type) {
      case 'success':
        return 'border-emerald-200 bg-white text-emerald-900';
      case 'error':
        return 'border-red-200 bg-white text-red-900';
      default:
        return 'border-slate-200 bg-white text-slate-900';
    }
  };

  return (
    <div
      role={type === 'error' ? 'alert' : 'status'}
      className={`flex max-w-sm items-start gap-3 rounded-xl border px-4 py-3 shadow-lg ${getStyles()}`}
    >
      <div className="mt-0.5 shrink-0" aria-hidden="true">
        {type === 'success' && (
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
        )}
        {type === 'error' && (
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
        )}
        {type === 'info' && (
          <svg
            className="h-4 w-4 text-[#113831]"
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
      <div className="flex-1">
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
        className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 sm:h-8 sm:w-8"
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
