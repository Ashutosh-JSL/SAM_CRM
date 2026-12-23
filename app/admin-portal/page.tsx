'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import AlertBanner from '../components/AlertBanner';
import AppShell from '../components/AppShell';
import {
  type FieldErrors,
  hasFieldErrors,
  validateEmployeeCode,
} from '../lib/formValidation';
import { hasRole } from '@/lib/roles';
import {
  ConfirmDeactivateModal,
  NotificationStack,
} from './_components/AdminPortalOverlays';
import AssignmentsLedger from './_components/AssignmentsLedger';
import AssignmentWorkbench from './_components/AssignmentWorkbench';
import {
  emptyEmployee,
  validateReportingOfficerInput,
  type AdminEmployee,
  type AdminPortalResponse,
  type AssignmentField,
  type FunctionOption,
  type Notification,
  type ReportingLookupStatus,
  type SearchField,
} from './_components/types';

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

  const fetchAdminPortalData = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch('/api/admin-portal', { signal });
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
    const controller = new AbortController();

    fetchAdminPortalData(controller.signal)
      .then((data) => {
        if (!cancelled && !controller.signal.aborted) {
          applyPortalData(data);
        }
      })
      .catch((loadError) => {
        if (
          cancelled ||
          controller.signal.aborted ||
          (loadError instanceof DOMException && loadError.name === 'AbortError')
        ) {
          return;
        }

        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Unable to load admin portal data.',
        );
      })
      .finally(() => {
        if (!cancelled && !controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [applyPortalData, canAccessAdmin, fetchAdminPortalData]);

  const resolveReportingOfficer = useCallback(
    async (
      code: string,
      signal?: AbortSignal,
    ): Promise<{ found: boolean; name: string }> => {
      const response = await fetch(
        `/api/admin-portal?lookupEmployeeId=${encodeURIComponent(code)}`,
        { signal },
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
    const controller = new AbortController();
    const lookupTimer = window.setTimeout(() => {
      resolveReportingOfficer(trimmedReportingCode, controller.signal)
        .then((result) => {
          if (!cancelled && !controller.signal.aborted) {
            setReportingEmployeeName(result.name);
            setReportingLookupStatus(result.found ? 'found' : 'not-found');
          }
        })
        .catch((lookupError) => {
          if (
            cancelled ||
            controller.signal.aborted ||
            (lookupError instanceof DOMException &&
              lookupError.name === 'AbortError')
          ) {
            return;
          }
          setReportingEmployeeName('');
          setReportingLookupStatus('not-found');
        });
    }, 350);

    return () => {
      cancelled = true;
      controller.abort();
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

  const distinctManagersCount = useMemo(() => {
    const set = new Set<string>();
    for (const emp of employees) {
      const code = emp.ReportingEmployeeCode?.trim().toUpperCase();
      if (code) {
        set.add(code);
      }
    }
    return set.size;
  }, [employees]);

  return (
    <AppShell pageTitle="Admin Portal">
      {(user) => (
        <>
          {hasRole(user.roles, 'Admin') ? (
            <section className="w-full px-4 py-6 sm:px-6 lg:px-8">
              <div className="mb-6 flex flex-col gap-3 border-b border-[#dce2ea] pb-5 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
                    Admin Portal
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Look up employees from Darwin and assign their active
                    function and reporting officer.
                  </p>
                </div>

                <dl className="grid grid-cols-3 divide-x divide-[#dce2ea] rounded-xl border border-[#dce2ea] bg-gradient-to-b from-white to-[#f6f8fc] shadow-xs">
                  <div className="px-4 py-2.5">
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                      Assigned
                    </dt>
                    <dd className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900">
                      {employees.length}
                    </dd>
                  </div>
                  <div className="px-4 py-2.5">
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                      Managers
                    </dt>
                    <dd className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#1e3a5f]">
                      {distinctManagersCount}
                    </dd>
                  </div>
                  <div className="px-4 py-2.5">
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                      Functions
                    </dt>
                    <dd className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900">
                      {functions.length}
                    </dd>
                  </div>
                </dl>
              </div>

              <AlertBanner tone="error" message={error} />
              <AlertBanner tone="success" message={message} />

              <div className="grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)] xl:items-start">
                <AssignmentWorkbench
                  formCardRef={formCardRef}
                  editingEmployeeCode={editingEmployeeCode}
                  employeeCode={employeeCode}
                  selectedEmployee={selectedEmployee}
                  functions={functions}
                  functionId={functionId}
                  reportingEmployeeCode={reportingEmployeeCode}
                  reportingEmployeeName={reportingEmployeeName}
                  reportingLookupStatus={reportingLookupStatus}
                  searchErrors={searchErrors}
                  formErrors={formErrors}
                  isLoading={isLoading}
                  isSearching={isSearching}
                  isFetchingReporting={isFetchingReporting}
                  isSaving={isSaving}
                  onEmployeeCodeChange={(nextValue) => {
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
                  onEmployeeCodeBlur={() =>
                    setSearchErrors({
                      employeeCode: validateEmployeeCode(
                        employeeCode,
                        'Employee code',
                        20,
                      ),
                    })
                  }
                  onSearchSubmit={handleSearch}
                  onFunctionChange={(nextValue) => {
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
                  onFunctionBlur={() =>
                    setFormErrors((current) => ({
                      ...current,
                      functionId: !functionId
                        ? 'Function is required.'
                        : undefined,
                    }))
                  }
                  onReportingCodeChange={(nextValue) => {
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
                        reportingEmployeeCode: validateReportingOfficerInput(
                          nextValue,
                          selectedEmployee.EmployeeCode,
                        ),
                      }));
                    }
                  }}
                  onReportingCodeBlur={() =>
                    setFormErrors((current) => ({
                      ...current,
                      reportingEmployeeCode: validateReportingOfficerInput(
                        reportingEmployeeCode,
                        selectedEmployee.EmployeeCode,
                      ),
                    }))
                  }
                  onFetchReportingOfficer={() =>
                    void handleFetchReportingOfficer()
                  }
                  onAssignmentSubmit={handleSubmit}
                  onReset={() => resetFormState()}
                />

                <AssignmentsLedger
                  employees={employees}
                  functions={functions}
                  editingEmployeeCode={editingEmployeeCode}
                  isLoading={isLoading}
                  onRefresh={() => void loadEmployees()}
                  onEdit={handleStartEdit}
                  onDeactivate={setPendingDeactivate}
                />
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

          <NotificationStack
            notifications={notifications}
            onClose={removeNotification}
          />
        </>
      )}
    </AppShell>
  );
}
