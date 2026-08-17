'use client';

import { useEffect, useState } from 'react';
import * as React from 'react';
import AppShell from '../components/AppShell';
import { hasRole } from '@/lib/roles';

// Toast notification interface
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

export default function AdminPortalPage() {
  const [employees, setEmployees] = useState<AdminEmployee[]>([]);
  const [functions, setFunctions] = useState<FunctionOption[]>([]);
  const [selectedEmployee, setSelectedEmployee] =
    useState<AdminEmployee>(emptyEmployee);
  const [employeeCode, setEmployeeCode] = useState('');
  const [functionId, setFunctionId] = useState('');
  const [reportingEmployeeCode, setReportingEmployeeCode] = useState('');
  const [reportingEmployeeName, setReportingEmployeeName] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [notifications, setNotifications] = useState<Notification[]>([]);

  // Helper functions for notifications
  const removeNotification = (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  };

  const addNotification = (type: 'success' | 'error' | 'info', message: string) => {
    const id = Math.random().toString(36).substring(7);
    setNotifications((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setNotifications((prev) => prev.filter((n) => n.id !== id));
    }, 10000);
  };

  const loadEmployees = async () => {
    setIsLoading(true);
    setError('');

    try {
      const response = await fetch('/api/admin-portal');
      const data = (await response.json()) as AdminPortalResponse;

      if (!response.ok) {
        throw new Error(data.message ?? 'Unable to load admin portal data.');
      }

      setEmployees(data.employees ?? []);
      setFunctions(data.functions ?? []);
      setFunctionId((current) => current || String(data.functions?.[0]?.FunctionID ?? ''));
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Unable to load admin portal data.',
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;

    async function loadInitialEmployees() {
      setIsLoading(true);
      setError('');

      try {
        const response = await fetch('/api/admin-portal');
        const data = (await response.json()) as AdminPortalResponse;

        if (!response.ok) {
          throw new Error(data.message ?? 'Unable to load admin portal data.');
        }

        if (!ignore) {
          setEmployees(data.employees ?? []);
          setFunctions(data.functions ?? []);
          setFunctionId((current) =>
            current || String(data.functions?.[0]?.FunctionID ?? ''),
          );
        }
      } catch (loadError) {
        if (!ignore) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Unable to load admin portal data.',
          );
        }
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    }

    loadInitialEmployees();

    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    let ignore = false;
    const trimmedReportingCode = reportingEmployeeCode.trim();

    if (!trimmedReportingCode) {
      setReportingEmployeeName('');
      return;
    }

    const lookupReportingEmployee = async () => {
      try {
        const response = await fetch(
          `/api/admin-portal?lookupEmployeeId=${encodeURIComponent(
            trimmedReportingCode,
          )}`,
        );
        const data = (await response.json()) as AdminPortalResponse;

        if (!ignore) {
          setReportingEmployeeName(
            response.ok && data.employee?.EmployeeName
              ? data.employee.EmployeeName
              : '',
          );
        }
      } catch {
        if (!ignore) {
          setReportingEmployeeName('');
        }
      }
    };

    const lookupTimer = window.setTimeout(lookupReportingEmployee, 350);

    return () => {
      ignore = true;
      window.clearTimeout(lookupTimer);
    };
  }, [reportingEmployeeCode]);

  const handleSearch = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');

    const trimmedEmployeeCode = employeeCode.trim();

    if (!trimmedEmployeeCode) {
      setError('Employee code is required.');
      return;
    }

    setIsSearching(true);

    try {
      const response = await fetch(
        `/api/admin-portal?employeeId=${encodeURIComponent(trimmedEmployeeCode)}`,
      );
      const data = (await response.json()) as AdminPortalResponse;

      if (!response.ok || !data.employee) {
        setSelectedEmployee(emptyEmployee);
        setFunctionId(String(data.functions?.[0]?.FunctionID ?? ''));
        setReportingEmployeeCode('');
        setReportingEmployeeName('');
        setError(data.message ?? 'Employee code was not found.');
        return;
      }

      setFunctions(data.functions ?? functions);
      setSelectedEmployee(data.employee);
      setFunctionId(
        data.employee.FunctionID
          ? String(data.employee.FunctionID)
          : String((data.functions ?? functions)[0]?.FunctionID ?? ''),
      );
      setReportingEmployeeCode(data.employee.ReportingEmployeeCode ?? '');
      setReportingEmployeeName(data.employee.ReportingEmployeeName ?? '');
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
      return;
    }

    if (!functionId) {
      setError('Function is required.');
      return;
    }

    if (!reportingEmployeeCode.trim()) {
      setError('Reporting employee code is required.');
      return;
    }

    setIsSaving(true);

    try {
      const response = await fetch('/api/admin-portal', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          employeeId: selectedEmployee.EmployeeCode,
          functionId,
          reportingEmployeeCode,
        }),
      });
      const data = (await response.json()) as AdminPortalResponse;

      if (!response.ok) {
        setError(data.message ?? 'Unable to save reporting field.');
        return;
      }

      setMessage(data.message ?? 'Reporting field saved successfully.');
      setSelectedEmployee((current) => ({
        ...current,
        FunctionID: Number(functionId),
        FunctionName:
          functions.find((item) => String(item.FunctionID) === functionId)
            ?.FunctionName ?? current.FunctionName,
        ReportingEmployeeCode: reportingEmployeeCode.trim(),
        ReportingEmployeeName: reportingEmployeeName,
        ReportingField: reportingEmployeeCode.trim(),
      }));
      await loadEmployees();

      // Show notification based on email status
      if (data.emailSent !== undefined) {
        addNotification(
          data.emailSent ? 'success' : 'info',
          data.message || (data.emailSent ? 'Email sent successfully!' : 'Reporting field saved (email not sent)'),
        );
      } else {
        setMessage(data.message ?? 'Reporting field saved successfully.');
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
            <section className="w-full px-3 py-6 sm:px-5 lg:px-8">
              <div className="mb-6 rounded-lg border border-slate-200 bg-white px-5 py-4 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-2xl font-semibold text-slate-950">
                      Admin Portal
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      Employee details are fetched from Darwin. Reporting field is entered here.
                    </p>
                  </div>
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
                    Employees: {employees.length}
                  </span>
                </div>
              </div>

              {/* Error Banner */}
              {error ? (
                <p className="mb-5 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {error}
                </p>
              ) : null}

              {message ? (
                <p className="mb-5 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                  {message}
                </p>
              ) : null}

              <div className="grid gap-5 xl:grid-cols-[420px_minmax(0,1fr)]">
                <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-[0_18px_60px_rgba(15,23,42,0.08)]">
                  <form onSubmit={handleSearch}>
                    <label className="block">
                      <span className="mb-2 block text-sm font-medium text-slate-700">
                        Employee Code
                      </span>
                      <div className="flex gap-3">
                        <input
                          type="text"
                          required
                          maxLength={20}
                          value={employeeCode}
                          onChange={(event) => setEmployeeCode(event.target.value)}
                          className="h-11 min-w-0 flex-1 rounded-md border border-slate-300 px-3 outline-none transition focus:border-[#1b8484] focus:ring-4 focus:ring-[#1b8484]/15"
                          placeholder="90012026"
                        />
                        <button
                          type="submit"
                          disabled={isSearching}
                          className="h-11 rounded-md bg-[#123c35] px-4 text-sm font-semibold text-white transition hover:bg-[#0f302b] disabled:cursor-not-allowed disabled:bg-slate-400"
                        >
                          {isSearching ? 'Loading...' : 'Load'}
                        </button>
                      </div>
                    </label>
                  </form>

                  <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                    <label className="block">
                      <span className="mb-2 block text-sm font-medium text-slate-700">
                        Employee Name
                      </span>
                      <input
                        type="text"
                        readOnly
                        value={selectedEmployee.EmployeeName ?? ''}
                        className="h-11 w-full rounded-md border border-slate-200 bg-slate-50 px-3 text-slate-700 outline-none"
                      />
                    </label>

                    <label className="block">
                      <span className="mb-2 block text-sm font-medium text-slate-700">
                        Employee Designation
                      </span>
                      <input
                        type="text"
                        readOnly
                        value={selectedEmployee.Designation ?? ''}
                        className="h-11 w-full rounded-md border border-slate-200 bg-slate-50 px-3 text-slate-700 outline-none"
                      />
                    </label>

                    <label className="block">
                      <span className="mb-2 block text-sm font-medium text-slate-700">
                        Department
                      </span>
                      <input
                        type="text"
                        readOnly
                        value={selectedEmployee.Department ?? ''}
                        className="h-11 w-full rounded-md border border-slate-200 bg-slate-50 px-3 text-slate-700 outline-none"
                      />
                    </label>

                    <label className="block">
                      <span className="mb-2 block text-sm font-medium text-slate-700">
                        Function
                      </span>
                      <select
                        required
                        disabled={isLoading || functions.length === 0}
                        value={functionId}
                        onChange={(event) => setFunctionId(event.target.value)}
                        className="h-11 w-full rounded-md border border-slate-300 bg-white px-3 outline-none transition focus:border-[#1b8484] focus:ring-4 focus:ring-[#1b8484]/15 disabled:bg-slate-100"
                      >
                        <option value="">Select function</option>
                        {functions.map((item) => (
                          <option key={item.FunctionID} value={item.FunctionID}>
                            {item.FunctionName ?? item.FunctionID}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block">
                      <span className="mb-2 block text-sm font-medium text-slate-700">
                        Reporting Emp Code
                      </span>
                      <input
                        type="text"
                        required
                        maxLength={20}
                        value={reportingEmployeeCode}
                        onChange={(event) =>
                          setReportingEmployeeCode(event.target.value)
                        }
                        className="h-11 w-full rounded-md border border-slate-300 px-3 outline-none transition focus:border-[#1b8484] focus:ring-4 focus:ring-[#1b8484]/15"
                        placeholder="Enter reporting employee code"
                      />
                    </label>

                    <label className="block">
                      <span className="mb-2 block text-sm font-medium text-slate-700">
                        Reporting Name
                      </span>
                      <input
                        type="text"
                        readOnly
                        value={reportingEmployeeName}
                        className="h-11 w-full rounded-md border border-slate-200 bg-slate-50 px-3 text-slate-700 outline-none"
                      />
                    </label>

                    <button
                      type="submit"
                      disabled={
                        isSaving ||
                        !selectedEmployee.EmployeeCode ||
                        !functionId ||
                        !reportingEmployeeCode.trim()
                      }
                      className="h-11 rounded-md bg-[#123c35] px-5 text-sm font-semibold text-white transition hover:bg-[#0f302b] disabled:cursor-not-allowed disabled:bg-slate-400"
                    >
                      {isSaving ? 'Saving...' : 'Save Reporting Officer'}
                    </button>
                  </form>
                </section>

                <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-[0_18px_60px_rgba(15,23,42,0.06)]">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold">Admin Employee Grid</h2>
                      <span className="text-xs font-semibold text-slate-500">
                        Latest Darwin employees with saved reporting values
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-slate-500">
                      {isLoading ? 'Loading...' : 'Top 100'}
                    </span>
                  </div>
                  <div className="overflow-x-auto rounded-md border border-slate-200">
                    <table className="w-full min-w-[1160px] border-collapse text-left text-sm">
                      <thead className="bg-[#f8faf9] text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Employee Code</th>
                          <th className="px-4 py-3 font-semibold">Employee Name</th>
                          <th className="px-4 py-3 font-semibold">Designation</th>
                          <th className="px-4 py-3 font-semibold">Department</th>
                          <th className="px-4 py-3 font-semibold">Function</th>
                          <th className="px-4 py-3 font-semibold">Reporting Code</th>
                          <th className="px-4 py-3 font-semibold">Reporting Name</th>
                          <th className="px-4 py-3 font-semibold">Updated By</th>
                          <th className="px-4 py-3 font-semibold">Updated Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {employees.length > 0 ? (
                          employees.map((employee) => (
                            <tr
                              key={employee.EmployeeCode}
                              className="transition hover:bg-[#f8faf9]"
                            >
                              <td className="px-4 py-3 font-semibold text-slate-800">
                                {employee.EmployeeCode}
                              </td>
                              <td className="px-4 py-3 text-slate-700">
                                {employee.EmployeeName ?? '-'}
                              </td>
                              <td className="px-4 py-3 text-slate-700">
                                {employee.Designation ?? '-'}
                              </td>
                              <td className="px-4 py-3 text-slate-700">
                                {employee.Department ?? '-'}
                              </td>
                              <td className="px-4 py-3 text-slate-700">
                                {employee.FunctionName ?? '-'}
                              </td>
                              <td className="px-4 py-3 text-slate-700">
                                {employee.ReportingEmployeeCode ?? '-'}
                              </td>
                              <td className="px-4 py-3 text-slate-700">
                                {employee.ReportingEmployeeName ?? '-'}
                              </td>
                              <td className="px-4 py-3 text-slate-700">
                                {employee.UpdatedBy ?? '-'}
                              </td>
                              <td className="px-4 py-3 text-slate-700">
                                {employee.UpdatedDate ?? '-'}
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td
                              colSpan={9}
                              className="px-4 py-6 text-center text-slate-500"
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
            <section className="w-full px-3 py-6 sm:px-5 lg:px-8">
              <div className="rounded-lg border border-red-200 bg-red-50 px-5 py-4 text-sm font-semibold text-red-700">
                Admin access is required to open Admin Portal.
              </div>
            </section>
          )}

          {/* Notification Toast Container */}
          <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2">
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

function NotificationToast({
  notification,
  onClose,
}: {
  notification: Notification;
  onClose: () => void;
}) {
  const { type, message } = notification;

  useEffect(() => {
    const timer = setTimeout(onClose, 10000);
    return () => clearTimeout(timer);
  }, [onClose]);

  const getStyles = () => {
    switch (type) {
      case 'success':
        return 'border-emerald-200 bg-emerald-50 text-emerald-800';
      case 'error':
        return 'border-red-200 bg-red-50 text-red-800';
      default:
        return 'border-blue-200 bg-blue-50 text-blue-800';
    }
  };

  const getTextStyles = () => {
    switch (type) {
      case 'success':
        return 'text-emerald-900';
      case 'error':
        return 'text-red-900';
      default:
        return 'text-blue-900';
    }
  };

  return (
    <div
      className={`mb-4 flex max-w-sm items-start gap-3 rounded-lg border px-4 py-3 shadow-lg transition-all hover:shadow-md animate-in fade-in slide-in-from-bottom-5 duration-300 ${getStyles()}`}
    >
      <div className="mt-1 shrink-0">
        {type === 'success' && (
          <svg className="h-5 w-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        )}
        {type === 'error' && (
          <svg className="h-5 w-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        )}
        {type === 'info' && (
          <svg className="h-5 w-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        )}
      </div>
      <div className="flex-1">
        <p className="text-sm font-medium">
          {type === 'success' ? 'Success' : type === 'error' ? 'Error' : 'Information'}
        </p>
        <p className={`mt-1 text-sm ${getTextStyles()}`}>{message}</p>
      </div>
      <button
        onClick={onClose}
        className="mt-1 shrink-0 rounded p-1 hover:bg-black/5 focus:outline-none"
        aria-label="Close notification"
      >
        <svg className="h-4 w-4 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  );
}