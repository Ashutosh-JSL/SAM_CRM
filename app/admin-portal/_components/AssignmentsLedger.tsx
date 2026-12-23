'use client';

import { useMemo, useState } from 'react';
import CustomSelect from '@/app/components/CustomSelect';
import {
  type AdminEmployee,
  type AdminSortKey,
  type FunctionOption,
} from './types';

type AssignmentsLedgerProps = {
  employees: AdminEmployee[];
  functions: FunctionOption[];
  editingEmployeeCode: string | null;
  isLoading: boolean;
  onRefresh: () => void;
  onEdit: (employee: AdminEmployee) => void;
  onDeactivate: (employee: AdminEmployee) => void;
};

export default function AssignmentsLedger({
  employees,
  functions,
  editingEmployeeCode,
  isLoading,
  onRefresh,
  onEdit,
  onDeactivate,
}: AssignmentsLedgerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [functionFilter, setFunctionFilter] = useState('all');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [sortBy, setSortBy] = useState<AdminSortKey>('updated-desc');

  const functionCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const emp of employees) {
      if (emp.FunctionID !== null) {
        const key = String(emp.FunctionID);
        map.set(key, (map.get(key) ?? 0) + 1);
      }
    }
    return map;
  }, [employees]);

  const departmentOptions = useMemo(() => {
    const set = new Set<string>();
    for (const emp of employees) {
      const dept = emp.Department?.trim();
      if (dept) {
        set.add(dept);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [employees]);

  const effectiveFunctionFilter =
    functionFilter !== 'all' &&
    functions.some((item) => String(item.FunctionID) === functionFilter)
      ? functionFilter
      : 'all';

  const effectiveDepartmentFilter =
    departmentFilter !== 'all' && departmentOptions.includes(departmentFilter)
      ? departmentFilter
      : 'all';

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    effectiveFunctionFilter !== 'all' ||
    effectiveDepartmentFilter !== 'all';

  const filteredEmployees = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const matches = employees.filter((emp) => {
      if (
        effectiveFunctionFilter !== 'all' &&
        String(emp.FunctionID ?? '') !== effectiveFunctionFilter
      ) {
        return false;
      }

      if (
        effectiveDepartmentFilter !== 'all' &&
        (emp.Department?.trim() ?? '') !== effectiveDepartmentFilter
      ) {
        return false;
      }

      if (!query) {
        return true;
      }

      const haystack = [
        emp.EmployeeCode,
        emp.EmployeeName,
        emp.Designation,
        emp.Department,
        emp.FunctionName,
        emp.ReportingEmployeeCode,
        emp.ReportingEmployeeName,
        emp.UpdatedBy,
        emp.UpdatedDate,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return haystack.includes(query);
    });

    return [...matches].sort((a, b) => {
      if (sortBy === 'code-asc') {
        return a.EmployeeCode.localeCompare(b.EmployeeCode);
      }
      if (sortBy === 'name-asc') {
        const nameA = (a.EmployeeName ?? a.EmployeeCode).trim();
        const nameB = (b.EmployeeName ?? b.EmployeeCode).trim();
        return (
          nameA.localeCompare(nameB) ||
          a.EmployeeCode.localeCompare(b.EmployeeCode)
        );
      }
      if (sortBy === 'function-asc') {
        const fnA = (a.FunctionName ?? '').trim();
        const fnB = (b.FunctionName ?? '').trim();
        return (
          fnA.localeCompare(fnB) || a.EmployeeCode.localeCompare(b.EmployeeCode)
        );
      }
      const dateA = a.UpdatedDate ?? '';
      const dateB = b.UpdatedDate ?? '';
      return (
        dateB.localeCompare(dateA) ||
        a.EmployeeCode.localeCompare(b.EmployeeCode)
      );
    });
  }, [
    effectiveDepartmentFilter,
    effectiveFunctionFilter,
    employees,
    searchQuery,
    sortBy,
  ]);

  const clearFilters = () => {
    setSearchQuery('');
    setFunctionFilter('all');
    setDepartmentFilter('all');
  };

  return (
    <section
      aria-label="Assigned reporting officers"
      className="min-w-0 overflow-hidden rounded-xl border border-[#dce2ea] bg-gradient-to-b from-white to-[#fafcfe] shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#dce2ea] bg-gradient-to-b from-white to-[#f8fafc] px-4 py-3.5 sm:px-5">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Assigned Reporting Officers
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            {isLoading && employees.length === 0
              ? 'Loading assignments...'
              : hasActiveFilters
                ? `Showing ${filteredEmployees.length} of ${employees.length} records`
                : `Latest ${employees.length} saved assignments`}
          </p>
        </div>

        <button
          type="button"
          disabled={isLoading}
          onClick={onRefresh}
          aria-label="Refresh reporting assignments"
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 sm:h-8"
        >
          <svg
            className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
            />
          </svg>
          Refresh
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="border-b border-[#dce2ea] bg-gradient-to-b from-[#f6f8fc] to-[#eef2f7] px-4 py-3 sm:px-5">
        <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-end">
          <div className="min-w-0 flex-1 lg:min-w-56">
            <label
              htmlFor="admin-ledger-search"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-600"
            >
              Search
            </label>
            <input
              id="admin-ledger-search"
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search code, name, dept, manager..."
              className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-base text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-[#1e3a5f] focus:ring-2 focus:ring-[#1e3a5f]/15 sm:h-9 sm:text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-end">
            <div className="sm:w-40">
              <label
                htmlFor="admin-ledger-function"
                className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-600"
              >
                Function
              </label>
              <CustomSelect
                id="admin-ledger-function"
                disabled={isLoading || functions.length === 0}
                value={effectiveFunctionFilter}
                onChange={setFunctionFilter}
                options={[
                  { value: 'all', label: 'All Functions' },
                  ...functions.map((item) => {
                    const key = String(item.FunctionID);
                    const count = functionCounts.get(key) ?? 0;
                    return {
                      value: key,
                      label: `${item.FunctionName ?? item.FunctionID} (${count})`,
                    };
                  }),
                ]}
              />
            </div>

            <div className="sm:w-40">
              <label
                htmlFor="admin-ledger-department"
                className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-600"
              >
                Department
              </label>
              <CustomSelect
                id="admin-ledger-department"
                disabled={isLoading || departmentOptions.length === 0}
                value={effectiveDepartmentFilter}
                onChange={setDepartmentFilter}
                options={[
                  { value: 'all', label: 'All Departments' },
                  ...departmentOptions.map((dept) => ({
                    value: dept,
                    label: dept,
                  })),
                ]}
              />
            </div>

            <div className="col-span-2 sm:col-span-1 sm:w-44">
              <label
                htmlFor="admin-ledger-sort"
                className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-600"
              >
                Sort By
              </label>
              <CustomSelect
                id="admin-ledger-sort"
                value={sortBy}
                onChange={(nextValue) => setSortBy(nextValue as AdminSortKey)}
                options={[
                  { value: 'updated-desc', label: 'Sort: Latest Updated' },
                  { value: 'code-asc', label: 'Sort: Code (A–Z)' },
                  { value: 'name-asc', label: 'Sort: Name (A–Z)' },
                  { value: 'function-asc', label: 'Sort: Function (A–Z)' },
                ]}
              />
            </div>

            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="col-span-2 h-11 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 sm:col-span-1 sm:h-9"
              >
                Clear
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Mobile / Tablet Card View */}
      <div className="divide-y divide-slate-200 md:hidden">
        {isLoading && employees.length === 0 ? (
          <div className="px-4 py-8 text-center text-sm text-slate-500">
            Loading Darwin employees...
          </div>
        ) : filteredEmployees.length > 0 ? (
          filteredEmployees.map((employee) => {
            const isBeingEdited =
              editingEmployeeCode?.toUpperCase() ===
              employee.EmployeeCode.toUpperCase();

            return (
              <article
                key={employee.EmployeeCode}
                className={`space-y-3 p-4 ${
                  isBeingEdited
                    ? 'bg-[#1e3a5f]/5 shadow-[inset_3px_0_0_#1e3a5f]'
                    : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-semibold text-[#1e3a5f]">
                      {employee.EmployeeCode}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-slate-900">
                      {employee.EmployeeName ?? '-'}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-md border px-2 py-0.5 text-xs font-medium ${
                      effectiveFunctionFilter !== 'all' &&
                      String(employee.FunctionID ?? '') ===
                        effectiveFunctionFilter
                        ? 'border-blue-300 bg-blue-50 text-[#1e3a5f]'
                        : 'border-slate-200 bg-slate-50 text-slate-700'
                    }`}
                  >
                    {employee.FunctionName ?? '-'}
                  </span>
                </div>

                <dl className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg border border-slate-100 bg-[#f4f6f9]/80 p-2.5 text-xs">
                  <div>
                    <dt className="text-[11px] text-slate-500">Designation</dt>
                    <dd className="mt-0.5 text-slate-800">
                      {employee.Designation ?? '-'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-500">Department</dt>
                    <dd className="mt-0.5 text-slate-800">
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
                      </span>
                      {employee.ReportingEmployeeName
                        ? ` — ${employee.ReportingEmployeeName}`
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

                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => onEdit(employee)}
                    className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-[#1e3a5f] hover:text-[#1e3a5f]"
                  >
                    {isBeingEdited ? 'Editing...' : 'Edit'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeactivate(employee)}
                    className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-lg border border-red-200 bg-red-50/60 px-3 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100"
                  >
                    Deactivate
                  </button>
                </div>
              </article>
            );
          })
        ) : (
          <div className="space-y-3 px-4 py-8 text-center text-sm text-slate-500">
            <p>
              {hasActiveFilters
                ? 'No reporting assignments match the current filters.'
                : 'No saved reporting assignments found.'}
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex h-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-[#1e3a5f] hover:text-[#1e3a5f]"
              >
                Clear Filters
              </button>
            ) : null}
          </div>
        )}
      </div>

      {/* Desktop Table View */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[760px] border-collapse text-left text-sm">
          <thead className="border-b border-[#dce2ea] bg-gradient-to-b from-[#f5f7fb] to-[#ecf0f6] text-[11px] font-medium uppercase tracking-wider text-slate-600">
            <tr>
              <th scope="col" className="px-5 py-3">
                Employee
              </th>
              <th scope="col" className="px-4 py-3">
                Function &amp; Dept
              </th>
              <th scope="col" className="px-4 py-3">
                Reporting Officer
              </th>
              <th scope="col" className="px-4 py-3">
                Updated
              </th>
              <th scope="col" className="px-5 py-3 text-right">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading && employees.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-5 py-10 text-center text-sm text-slate-500"
                >
                  Loading Darwin employees...
                </td>
              </tr>
            ) : filteredEmployees.length > 0 ? (
              filteredEmployees.map((employee) => {
                const isBeingEdited =
                  editingEmployeeCode?.toUpperCase() ===
                  employee.EmployeeCode.toUpperCase();
                const isFunctionMatch =
                  effectiveFunctionFilter !== 'all' &&
                  String(employee.FunctionID ?? '') === effectiveFunctionFilter;

                return (
                  <tr
                    key={employee.EmployeeCode}
                    className={`transition-colors ${
                      isBeingEdited
                        ? 'bg-[#1e3a5f]/5 shadow-[inset_3px_0_0_#1e3a5f]'
                        : 'hover:bg-[#f4f6f9]/70'
                    }`}
                  >
                    <td className="px-5 py-3 align-top">
                      <p className="text-xs font-semibold text-slate-900">
                        {employee.EmployeeName ?? '-'}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-[#1e3a5f]">
                        {employee.EmployeeCode}
                      </p>
                      {employee.Designation ? (
                        <p className="mt-0.5 max-w-52 truncate text-[11px] text-slate-500">
                          {employee.Designation}
                        </p>
                      ) : null}
                    </td>

                    <td className="px-4 py-3 align-top">
                      <span
                        className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                          isFunctionMatch
                            ? 'border-blue-300 bg-blue-50 text-[#1e3a5f]'
                            : 'border-slate-200 bg-slate-50 text-slate-700'
                        }`}
                      >
                        {employee.FunctionName ?? '-'}
                      </span>
                      <p className="mt-1 max-w-48 truncate text-[11px] text-slate-500">
                        {employee.Department ?? '-'}
                      </p>
                    </td>

                    <td className="px-4 py-3 align-top">
                      <p className="text-xs font-medium text-slate-800">
                        {employee.ReportingEmployeeName ?? '-'}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                        {employee.ReportingEmployeeCode ?? '-'}
                      </p>
                    </td>

                    <td className="px-4 py-3 align-top">
                      <p className="font-mono text-[11px] tabular-nums text-slate-700">
                        {employee.UpdatedDate ?? '-'}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                        {employee.UpdatedBy ? `By ${employee.UpdatedBy}` : '-'}
                      </p>
                    </td>

                    <td className="px-5 py-3 text-right align-top">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onEdit(employee)}
                          className="h-8 cursor-pointer rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-[#1e3a5f] hover:text-[#1e3a5f]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeactivate(employee)}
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
                  colSpan={5}
                  className="px-5 py-10 text-center text-sm text-slate-500"
                >
                  <div className="space-y-3">
                    <p>
                      {hasActiveFilters
                        ? 'No reporting assignments match the current filters.'
                        : 'No saved reporting assignments found.'}
                    </p>
                    {hasActiveFilters ? (
                      <button
                        type="button"
                        onClick={clearFilters}
                        className="inline-flex h-8 cursor-pointer items-center justify-center rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-[#1e3a5f] hover:text-[#1e3a5f]"
                      >
                        Clear Filters
                      </button>
                    ) : null}
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
