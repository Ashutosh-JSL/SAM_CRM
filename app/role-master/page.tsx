'use client';

import { useEffect, useState } from 'react';
import AppShell from '../components/AppShell';
import { hasRole, masterRoles } from '@/lib/roles';

type RoleAssignment = {
  RoleAuth_ID: number;
  UserID: string;
  Employee_Name: string | null;
  Role_ID: number;
  Role_Desc: string;
  CrBy: string | null;
  CrDt: string | null;
};

type RoleMasterResponse = {
  success?: boolean;
  message?: string;
  roles?: string[];
  assignments?: RoleAssignment[];
  assignment?: RoleAssignment;
};

export default function RoleMasterPage() {
  const [assignments, setAssignments] = useState<RoleAssignment[]>([]);
  const [roleOptions, setRoleOptions] = useState<string[]>([...masterRoles]);
  const [employeeId, setEmployeeId] = useState('');
  const [role, setRole] = useState<string>(masterRoles[0]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadRoles = async () => {
    setIsLoading(true);
    setError('');

    try {
      const response = await fetch('/api/role-master');
      const data = (await response.json()) as RoleMasterResponse;

      if (!response.ok) {
        throw new Error(data.message ?? 'Unable to load roles.');
      }

      setAssignments(data.assignments ?? []);
      setRoleOptions(data.roles?.length ? data.roles : [...masterRoles]);
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'Unable to load roles.',
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;

    async function loadInitialRoles() {
      setIsLoading(true);
      setError('');

      try {
        const response = await fetch('/api/role-master');
        const data = (await response.json()) as RoleMasterResponse;

        if (!response.ok) {
          throw new Error(data.message ?? 'Unable to load roles.');
        }

        if (!ignore) {
          setAssignments(data.assignments ?? []);
          setRoleOptions(data.roles?.length ? data.roles : [...masterRoles]);
        }
      } catch (loadError) {
        if (!ignore) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Unable to load roles.',
          );
        }
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    }

    loadInitialRoles();

    return () => {
      ignore = true;
    };
  }, []);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');
    setIsSaving(true);

    try {
      const response = await fetch('/api/role-master', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ employeeId, role }),
      });
      const data = (await response.json()) as RoleMasterResponse;

      if (!response.ok) {
        setError(data.message ?? 'Unable to save role.');
        return;
      }

      setMessage(data.message ?? 'Role assigned successfully.');
      setEmployeeId('');
      setRole(masterRoles[0]);
      await loadRoles();
    } catch {
      setError('Could not reach the role master service.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AppShell pageTitle="Role Master">
      {(user) =>
        hasRole(user.roles, 'Admin') ? (
        <section className="w-full px-3 py-6 sm:px-5 lg:px-8">
          <div className="mb-6 rounded-lg border border-slate-200 bg-white px-5 py-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-semibold text-slate-950">
                  Role Master
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Assign Admin, Incharge, or Approval access to active employees.
                </p>
              </div>
              <span className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
                Assignments: {assignments.length}
              </span>
            </div>
          </div>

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

          <form
            onSubmit={handleSubmit}
            className="rounded-lg border border-slate-200 bg-white p-5 shadow-[0_18px_60px_rgba(15,23,42,0.08)]"
          >
            <div className="grid gap-4 md:grid-cols-[minmax(260px,1fr)_240px_auto] md:items-end xl:grid-cols-[minmax(420px,1fr)_280px_auto]">
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-slate-700">
                  Employee ID
                </span>
                <input
                  type="text"
                  required
                  maxLength={20}
                  value={employeeId}
                  onChange={(event) => setEmployeeId(event.target.value)}
                  className="h-11 w-full rounded-md border border-slate-300 px-3 outline-none transition focus:border-[#1b8484] focus:ring-4 focus:ring-[#1b8484]/15"
                  placeholder="90012026"
                />
              </label>
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-slate-700">
                  Role
                </span>
                <select
                  required
                  value={role}
                  onChange={(event) => setRole(event.target.value)}
                  className="h-11 w-full rounded-md border border-slate-300 bg-white px-3 outline-none transition focus:border-[#1b8484] focus:ring-4 focus:ring-[#1b8484]/15"
                >
                  {roleOptions.map((roleOption) => (
                    <option key={roleOption} value={roleOption}>
                      {roleOption}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="submit"
                disabled={isSaving || isLoading}
                className="h-11 rounded-md bg-[#123c35] px-5 text-sm font-semibold text-white transition hover:bg-[#0f302b] disabled:cursor-not-allowed disabled:bg-slate-400"
              >
                {isSaving ? 'Saving...' : 'Assign Role'}
              </button>
            </div>
          </form>

          <section className="mt-8 rounded-lg border border-slate-200 bg-white p-5 shadow-[0_18px_60px_rgba(15,23,42,0.06)]">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Role Assignment Grid</h2>
              <span className="text-xs font-semibold text-slate-500">
                Active assignments
              </span>
            </div>
            <div className="overflow-x-auto rounded-md border border-slate-200">
              <table className="w-full min-w-[960px] border-collapse text-left text-sm">
                <thead className="bg-[#f8faf9] text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Employee ID</th>
                    <th className="px-4 py-3 font-semibold">Employee Name</th>
                    <th className="px-4 py-3 font-semibold">Role</th>
                    <th className="px-4 py-3 font-semibold">Created By</th>
                    <th className="px-4 py-3 font-semibold">Created Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {assignments.length > 0 ? (
                    assignments.map((assignment) => (
                      <tr
                        key={assignment.RoleAuth_ID}
                        className="transition hover:bg-[#f8faf9]"
                      >
                        <td className="px-4 py-3 font-semibold text-slate-800">
                          {assignment.UserID}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {assignment.Employee_Name ?? '-'}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {assignment.Role_Desc}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {assignment.CrBy ?? '-'}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {assignment.CrDt ?? '-'}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-6 text-center text-slate-500"
                      >
                        No active role assignments found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </section>
        ) : (
          <section className="w-full px-3 py-6 sm:px-5 lg:px-8">
            <div className="rounded-lg border border-red-200 bg-red-50 px-5 py-4 text-sm font-semibold text-red-700">
              Admin access is required to open Role Master.
            </div>
          </section>
        )
      }
    </AppShell>
  );
}
