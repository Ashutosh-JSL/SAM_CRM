'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AlertBanner from '../components/AlertBanner';
import AppShell from '../components/AppShell';
import CustomSelect from '../components/CustomSelect';
import FieldError from '../components/FieldError';
import {
  FieldErrors,
  hasFieldErrors,
  validateEmployeeCode,
} from '../lib/formValidation';
import { hasRole } from '@/lib/roles';

type RoleOption = {
  Role_ID: number;
  Role_Desc: string;
};

type RoleAssignment = {
  RoleAuth_ID: number;
  UserID: string;
  Employee_Name: string | null;
  Role_ID: number;
  Role_Desc: string;
  CrBy: string | null;
  CrDt: string | null;
};

type GroupedRoleAssignment = {
  UserID: string;
  Employee_Name: string | null;
  roles: Array<{
    RoleAuth_ID: number;
    Role_ID: number;
    Role_Desc: string;
    CrBy: string | null;
    CrDt: string | null;
  }>;
  latestCrBy: string | null;
  latestCrDt: string | null;
};

function groupRoleAssignmentsByUser(
  assignments: RoleAssignment[],
): GroupedRoleAssignment[] {
  const byUser = new Map<string, GroupedRoleAssignment>();

  for (const assignment of assignments) {
    const trimmedUserId = assignment.UserID.trim();
    const key = trimmedUserId.toUpperCase();
    let entry = byUser.get(key);

    if (!entry) {
      entry = {
        UserID: trimmedUserId || assignment.UserID,
        Employee_Name: assignment.Employee_Name,
        roles: [],
        latestCrBy: assignment.CrBy,
        latestCrDt: assignment.CrDt,
      };
      byUser.set(key, entry);
    } else if (!entry.Employee_Name && assignment.Employee_Name) {
      entry.Employee_Name = assignment.Employee_Name;
    }

    if (!entry.roles.some((item) => item.Role_ID === assignment.Role_ID)) {
      entry.roles.push({
        RoleAuth_ID: assignment.RoleAuth_ID,
        Role_ID: assignment.Role_ID,
        Role_Desc: assignment.Role_Desc,
        CrBy: assignment.CrBy,
        CrDt: assignment.CrDt,
      });
    }

    if (
      assignment.CrDt &&
      (!entry.latestCrDt || assignment.CrDt > entry.latestCrDt)
    ) {
      entry.latestCrDt = assignment.CrDt;
      entry.latestCrBy = assignment.CrBy;
    }
  }

  return Array.from(byUser.values());
}

function getRoleBadgeClasses(
  roleDesc: string,
  isHighlighted = false,
  isMuted = false,
): string {
  if (isHighlighted) {
    return 'inline-flex items-center rounded-md bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-[#1e3a5f] ring-2 ring-inset ring-[#2d5a8c]/70 shadow-xs';
  }
  const mutedClass = isMuted ? ' opacity-65' : '';
  if (roleDesc.trim().toLowerCase() === 'admin') {
    return `inline-flex items-center rounded-md bg-[#1e3a5f]/10 px-2.5 py-0.5 text-xs font-medium text-[#1e3a5f] ring-1 ring-inset ring-[#1e3a5f]/20${mutedClass}`;
  }
  return `inline-flex items-center rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-800 ring-1 ring-inset ring-slate-200${mutedClass}`;
}

function RoleBadgeList({
  roles,
  highlightedRoleId,
}: {
  roles: GroupedRoleAssignment['roles'];
  highlightedRoleId?: string;
}) {
  const hasHighlight = Boolean(highlightedRoleId);

  return (
    <div className="flex flex-wrap gap-1.5">
      {roles.map((roleItem) => {
        const isHighlighted =
          hasHighlight && String(roleItem.Role_ID) === highlightedRoleId;
        const auditTooltip = [
          roleItem.CrBy ? `By ${roleItem.CrBy}` : null,
          roleItem.CrDt,
        ]
          .filter(Boolean)
          .join(' · ');

        return (
          <span
            key={roleItem.RoleAuth_ID}
            title={auditTooltip || undefined}
            className={getRoleBadgeClasses(
              roleItem.Role_Desc,
              isHighlighted,
              hasHighlight && !isHighlighted,
            )}
          >
            {roleItem.Role_Desc}
          </span>
        );
      })}
    </div>
  );
}

type RoleMasterResponse = {
  success?: boolean;
  message?: string;
  roles?: string[];
  roleRecords?: RoleOption[];
  employee?: {
    EmployeeID: string;
    EmployeeName: string;
  } | null;
  assignments?: RoleAssignment[];
  assignment?: RoleAssignment;
};

type RoleFormField = 'employeeId' | 'role';
type EmployeeLookupStatus = 'idle' | 'loading' | 'found' | 'not-found';
type RoleAssignmentSort = 'user-asc' | 'name-asc' | 'updated-desc' | 'roles-desc';

export default function RoleMasterPage() {
  const [assignments, setAssignments] = useState<RoleAssignment[]>([]);
  const [roleOptions, setRoleOptions] = useState<RoleOption[]>([]);
  const [employeeId, setEmployeeId] = useState('');
  const [employeeName, setEmployeeName] = useState('');
  const [lookupStatus, setLookupStatus] =
    useState<EmployeeLookupStatus>('idle');
  const [roleId, setRoleId] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<RoleFormField>>(
    {},
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [editingGroup, setEditingGroup] =
    useState<GroupedRoleAssignment | null>(null);
  const [editingRoleIds, setEditingRoleIds] = useState<number[]>([]);
  const [editModalError, setEditModalError] = useState('');
  const [isUpdatingRoles, setIsUpdatingRoles] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [sortBy, setSortBy] = useState<RoleAssignmentSort>('user-asc');

  const applyRolesData = useCallback((data: RoleMasterResponse) => {
    const nextAssignments = data.assignments ?? [];
    const nextRoleOptions = data.roleRecords ?? [];

    setAssignments(nextAssignments);
    setRoleOptions(nextRoleOptions);
    setRoleId((current) =>
      current &&
      nextRoleOptions.some((item) => String(item.Role_ID) === current)
        ? current
        : '',
    );
    setRoleFilter((current) =>
      current !== 'all' &&
      nextRoleOptions.some((item) => String(item.Role_ID) === current)
        ? current
        : 'all',
    );
  }, []);

  const fetchRoleMasterData = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch('/api/role-master', { signal });
    const data = (await response.json()) as RoleMasterResponse;

    if (!response.ok) {
      throw new Error(data.message ?? 'Unable to load roles.');
    }

    return data;
  }, []);

  const loadRoles = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const data = await fetchRoleMasterData();
      applyRolesData(data);
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'Unable to load roles.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [applyRolesData, fetchRoleMasterData]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    fetchRoleMasterData(controller.signal)
      .then((data) => {
        if (!cancelled && !controller.signal.aborted) {
          applyRolesData(data);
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
            : 'Unable to load roles.',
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
  }, [applyRolesData, fetchRoleMasterData]);

  useEffect(() => {
    const trimmedEmployeeId = employeeId.trim();

    if (
      !trimmedEmployeeId ||
      validateEmployeeCode(trimmedEmployeeId, 'Employee ID', 20)
    ) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/role-master?lookupEmployeeId=${encodeURIComponent(
            trimmedEmployeeId,
          )}`,
          { signal: controller.signal },
        );
        const data = (await response.json()) as RoleMasterResponse;

        if (!controller.signal.aborted) {
          const foundName =
            response.ok && data.employee?.EmployeeName
              ? data.employee.EmployeeName
              : '';
          setEmployeeName(foundName);
          setLookupStatus(foundName ? 'found' : 'not-found');
        }
      } catch (lookupError) {
        if (
          lookupError instanceof DOMException &&
          lookupError.name === 'AbortError'
        ) {
          return;
        }

        if (!controller.signal.aborted) {
          setEmployeeName('');
          setLookupStatus('not-found');
        }
      }
    }, 300);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [employeeId]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');

    const nextErrors: FieldErrors<RoleFormField> = {
      employeeId: validateEmployeeCode(employeeId, 'Employee ID', 20),
      role: !roleId ? 'Role is required.' : undefined,
    };
    setFieldErrors(nextErrors);

    if (hasFieldErrors(nextErrors)) {
      const firstInvalid = nextErrors.employeeId
        ? 'role-employee-id'
        : 'role-select';
      document.getElementById(firstInvalid)?.focus();
      return;
    }

    const selectedRole = roleOptions.find(
      (item) => String(item.Role_ID) === roleId,
    );
    setIsSaving(true);

    try {
      const response = await fetch('/api/role-master', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          employeeId: employeeId.trim(),
          roleId: Number(roleId),
          role: selectedRole?.Role_Desc,
        }),
      });
      const data = (await response.json()) as RoleMasterResponse;

      if (!response.ok) {
        setError(data.message ?? 'Unable to save role.');
        return;
      }

      setMessage(data.message ?? 'Role assigned successfully.');
      setEmployeeId('');
      setEmployeeName('');
      setLookupStatus('idle');
      setRoleId('');
      setFieldErrors({});
      await loadRoles();
    } catch {
      setError('Could not reach the role master service.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenEditRoles = (group: GroupedRoleAssignment) => {
    setError('');
    setMessage('');
    setEditModalError('');
    setEditingGroup(group);
    setEditingRoleIds(group.roles.map((item) => item.Role_ID));
  };

  const handleToggleEditingRole = (targetRoleId: number) => {
    setEditModalError('');
    setEditingRoleIds((current) =>
      current.includes(targetRoleId)
        ? current.filter((id) => id !== targetRoleId)
        : [...current, targetRoleId],
    );
  };

  const handleSaveEditedRoles = async () => {
    if (!editingGroup) {
      return;
    }

    setEditModalError('');
    setError('');
    setMessage('');
    setIsUpdatingRoles(true);

    try {
      const response = await fetch('/api/role-master', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          employeeId: editingGroup.UserID,
          roleIds: editingRoleIds,
        }),
      });
      const data = (await response.json()) as RoleMasterResponse;

      if (!response.ok) {
        setEditModalError(data.message ?? 'Unable to update user roles.');
        return;
      }

      setEditingGroup(null);
      setEditingRoleIds([]);
      setMessage(
        data.message ?? `Updated roles for employee ${editingGroup.UserID}.`,
      );
      await loadRoles();
    } catch {
      setEditModalError('Could not reach the role master service.');
    } finally {
      setIsUpdatingRoles(false);
    }
  };

  const groupedAssignments = useMemo(
    () => groupRoleAssignmentsByUser(assignments),
    [assignments],
  );

  const roleUserCounts = useMemo(() => {
    const counts = new Map<number, number>();
    for (const group of groupedAssignments) {
      for (const roleItem of group.roles) {
        counts.set(roleItem.Role_ID, (counts.get(roleItem.Role_ID) ?? 0) + 1);
      }
    }
    return counts;
  }, [groupedAssignments]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 || roleFilter !== 'all';

  const filteredAssignments = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const matches = groupedAssignments.filter((group) => {
      if (
        roleFilter !== 'all' &&
        !group.roles.some((item) => String(item.Role_ID) === roleFilter)
      ) {
        return false;
      }

      if (!query) {
        return true;
      }

      const haystack = [
        group.UserID,
        group.Employee_Name,
        ...group.roles.map((item) => item.Role_Desc),
        ...group.roles.map((item) => item.CrBy),
        group.latestCrBy,
        group.latestCrDt,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return haystack.includes(query);
    });

    return [...matches].sort((a, b) => {
      if (sortBy === 'name-asc') {
        const nameA = (a.Employee_Name ?? a.UserID).trim();
        const nameB = (b.Employee_Name ?? b.UserID).trim();
        return nameA.localeCompare(nameB) || a.UserID.localeCompare(b.UserID);
      }

      if (sortBy === 'updated-desc') {
        const dateA = a.latestCrDt ?? '';
        const dateB = b.latestCrDt ?? '';
        return dateB.localeCompare(dateA) || a.UserID.localeCompare(b.UserID);
      }

      if (sortBy === 'roles-desc') {
        return (
          b.roles.length - a.roles.length || a.UserID.localeCompare(b.UserID)
        );
      }

      return a.UserID.localeCompare(b.UserID);
    });
  }, [groupedAssignments, roleFilter, searchQuery, sortBy]);

  const filteredRoleCount = useMemo(
    () =>
      filteredAssignments.reduce(
        (total, group) => total + group.roles.length,
        0,
      ),
    [filteredAssignments],
  );

  const clearFilters = () => {
    setSearchQuery('');
    setRoleFilter('all');
  };

  return (
    <AppShell pageTitle="Role Master">
      {(user) =>
        hasRole(user.roles, 'Admin') ? (
          <section className="w-full px-4 py-6 sm:px-6 lg:px-8">
            <div className="mb-6 flex flex-col gap-3 border-b border-[#dce2ea] pb-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
                  Role Master
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Assign active roles from Role Master to employees.
                </p>
              </div>
              <div className="grid grid-cols-2 divide-x divide-[#dce2ea] rounded-xl border border-[#dce2ea] bg-gradient-to-b from-white to-[#f6f8fc] shadow-xs">
                <div className="px-4 py-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Assigned Users
                  </p>
                  <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900">
                    {groupedAssignments.length}
                  </p>
                </div>
                <div className="px-4 py-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Total Roles
                  </p>
                  <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#1e3a5f]">
                    {assignments.length}
                  </p>
                </div>
              </div>
            </div>

            <AlertBanner tone="error" message={error} />
            <AlertBanner tone="success" message={message} />

            <form
              noValidate
              onSubmit={handleSubmit}
              className="rounded-xl border border-[#dce2ea] bg-gradient-to-b from-white to-[#fafcfe] p-5 shadow-xs"
            >
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-[minmax(200px,1fr)_minmax(240px,1.2fr)_220px_auto] lg:items-start">
                <div>
                  <label
                    htmlFor="role-employee-id"
                    className="mb-1.5 block text-xs font-medium text-slate-700"
                  >
                    Employee ID *
                  </label>
                  <input
                    id="role-employee-id"
                    type="text"
                    required
                    maxLength={20}
                    value={employeeId}
                    aria-invalid={Boolean(fieldErrors.employeeId)}
                    aria-describedby={
                      fieldErrors.employeeId
                        ? 'role-employee-id-error'
                        : 'role-employee-lookup-hint'
                    }
                    onChange={(event) => {
                      const nextValue = event.target.value;
                      setEmployeeId(nextValue);
                      const nextFormatError = validateEmployeeCode(
                        nextValue,
                        'Employee ID',
                        20,
                      );
                      if (!nextValue.trim() || nextFormatError) {
                        setEmployeeName('');
                        setLookupStatus('idle');
                      } else {
                        setEmployeeName('');
                        setLookupStatus('loading');
                      }
                      if (fieldErrors.employeeId) {
                        setFieldErrors((current) => ({
                          ...current,
                          employeeId: nextFormatError,
                        }));
                      }
                    }}
                    onBlur={() =>
                      setFieldErrors((current) => ({
                        ...current,
                        employeeId: validateEmployeeCode(
                          employeeId,
                          'Employee ID',
                          20,
                        ),
                      }))
                    }
                    className={`h-11 w-full rounded-lg border bg-white px-3 font-mono text-base text-slate-900 outline-none transition-colors duration-150 sm:h-10 sm:text-sm ${
                      fieldErrors.employeeId
                        ? 'border-red-300 focus:border-red-500 focus:ring-2 focus:ring-red-100'
                        : 'border-slate-200 focus:border-[#1e3a5f] focus:ring-2 focus:ring-[#1e3a5f]/15'
                    }`}
                    placeholder="90012026"
                  />
                  <FieldError
                    id="role-employee-id-error"
                    message={fieldErrors.employeeId}
                  />
                  {!fieldErrors.employeeId ? (
                    <p
                      id="role-employee-lookup-hint"
                      className={`mt-1 text-xs ${
                        lookupStatus === 'found'
                          ? 'text-emerald-700'
                          : lookupStatus === 'not-found'
                            ? 'text-amber-700'
                            : 'text-slate-500'
                      }`}
                    >
                      {lookupStatus === 'loading'
                        ? 'Looking up employee...'
                        : lookupStatus === 'found'
                          ? 'Active employee verified.'
                          : lookupStatus === 'not-found'
                            ? 'No active employee found for this ID.'
                            : 'Enter employee ID to view employee name.'}
                    </p>
                  ) : null}
                </div>
                <div>
                  <label
                    htmlFor="role-employee-name"
                    className="mb-1.5 block text-xs font-medium text-slate-700"
                  >
                    Employee Name
                  </label>
                  <input
                    id="role-employee-name"
                    type="text"
                    readOnly
                    value={employeeName}
                    placeholder={
                      lookupStatus === 'loading'
                        ? 'Looking up employee...'
                        : 'Auto-filled from Employee Master'
                    }
                    className="h-11 w-full rounded-lg border border-slate-200 bg-[#f0f3f7]/80 px-3 text-base text-slate-700 outline-none sm:h-10 sm:text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="role-select"
                    className="mb-1.5 block text-xs font-medium text-slate-700"
                  >
                    Role *
                  </label>
                  <CustomSelect
                    id="role-select"
                    size="md"
                    disabled={isLoading || roleOptions.length === 0}
                    value={roleId}
                    placeholder={
                      isLoading
                        ? 'Loading roles...'
                        : roleOptions.length === 0
                          ? 'No active roles found'
                          : 'Select role'
                    }
                    hasError={Boolean(fieldErrors.role)}
                    ariaInvalid={Boolean(fieldErrors.role)}
                    ariaDescribedBy={
                      fieldErrors.role ? 'role-select-error' : undefined
                    }
                    options={roleOptions.map((roleOption) => ({
                      value: String(roleOption.Role_ID),
                      label: roleOption.Role_Desc,
                    }))}
                    onChange={(nextValue) => {
                      setRoleId(nextValue);
                      if (fieldErrors.role) {
                        setFieldErrors((current) => ({
                          ...current,
                          role: !nextValue ? 'Role is required.' : undefined,
                        }));
                      }
                    }}
                    onBlur={() =>
                      setFieldErrors((current) => ({
                        ...current,
                        role: !roleId ? 'Role is required.' : undefined,
                      }))
                    }
                  />
                  <FieldError
                    id="role-select-error"
                    message={fieldErrors.role}
                  />
                </div>
                <div className="md:pt-[22px]">
                  <button
                    type="submit"
                    disabled={isSaving || isLoading}
                    aria-busy={isSaving}
                    className="h-11 w-full cursor-pointer rounded-lg bg-gradient-to-b from-[#254773] to-[#193252] px-5 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all duration-150 hover:from-[#1f3d63] hover:to-[#13263f] disabled:cursor-not-allowed disabled:from-transparent disabled:to-transparent disabled:bg-slate-300 disabled:text-slate-600 disabled:shadow-none sm:h-10 md:w-auto"
                  >
                    {isSaving ? 'Saving...' : 'Assign Role'}
                  </button>
                </div>
              </div>
            </form>

            <section className="mt-6 overflow-hidden rounded-xl border border-[#dce2ea] bg-gradient-to-b from-white to-[#fafcfe] shadow-xs">
              <div className="flex flex-col gap-3 border-b border-[#dce2ea] bg-gradient-to-b from-white to-[#f6f8fc] px-4 py-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Role Assignments
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {isLoading
                      ? 'Loading...'
                      : hasActiveFilters
                        ? `Showing ${filteredAssignments.length} of ${groupedAssignments.length} users · ${filteredRoleCount} roles`
                        : `${groupedAssignments.length} users · ${assignments.length} roles`}
                  </p>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">
                  <div className="min-w-0 sm:w-64">
                    <label
                      htmlFor="role-filter-search"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-600"
                    >
                      Search
                    </label>
                    <input
                      id="role-filter-search"
                      type="search"
                      value={searchQuery}
                      onChange={(event) => setSearchQuery(event.target.value)}
                      placeholder="Search ID, name, role, updated by..."
                      className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-base text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-[#1e3a5f] focus:ring-2 focus:ring-[#1e3a5f]/15 sm:h-9 sm:text-xs"
                    />
                  </div>

                  <div className="sm:w-44">
                    <label
                      htmlFor="role-filter-role"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-600"
                    >
                      Role
                    </label>
                    <CustomSelect
                      id="role-filter-role"
                      disabled={isLoading || roleOptions.length === 0}
                      value={roleFilter}
                      onChange={setRoleFilter}
                      options={[
                        { value: 'all', label: 'All Roles' },
                        ...roleOptions.map((roleOption) => ({
                          value: String(roleOption.Role_ID),
                          label: `${roleOption.Role_Desc} (${roleUserCounts.get(roleOption.Role_ID) ?? 0})`,
                        })),
                      ]}
                    />
                  </div>

                  <div className="sm:w-44">
                    <label
                      htmlFor="role-filter-sort"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-600"
                    >
                      Sort By
                    </label>
                    <CustomSelect
                      id="role-filter-sort"
                      value={sortBy}
                      onChange={(nextValue) =>
                        setSortBy(nextValue as RoleAssignmentSort)
                      }
                      options={[
                        { value: 'user-asc', label: 'Sort: ID (A–Z)' },
                        { value: 'name-asc', label: 'Sort: Name (A–Z)' },
                        { value: 'updated-desc', label: 'Sort: Latest Updated' },
                        { value: 'roles-desc', label: 'Sort: Most Roles' },
                      ]}
                    />
                  </div>

                  {hasActiveFilters ? (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="h-11 cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 sm:h-9"
                    >
                      Clear Filters
                    </button>
                  ) : null}
                </div>
              </div>

              {/* Mobile Card View */}
              <div className="divide-y divide-slate-200 md:hidden">
                {isLoading && groupedAssignments.length === 0 ? (
                  <div className="px-4 py-8 text-center text-sm text-slate-500">
                    Loading role assignments...
                  </div>
                ) : filteredAssignments.length > 0 ? (
                  filteredAssignments.map((group) => (
                    <article
                      key={group.UserID}
                      className="space-y-2.5 p-4"
                    >
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-semibold text-[#1e3a5f]">
                          {group.UserID}
                        </p>
                        <p className="mt-0.5 text-sm font-semibold text-slate-900">
                          {group.Employee_Name ?? '-'}
                        </p>
                      </div>
                      <RoleBadgeList
                        roles={group.roles}
                        highlightedRoleId={
                          roleFilter !== 'all' ? roleFilter : undefined
                        }
                      />
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>
                          By{' '}
                          <span className="font-mono text-slate-700">
                            {group.latestCrBy ?? '-'}
                          </span>
                        </span>
                        <span className="font-mono tabular-nums">
                          {group.latestCrDt ?? '-'}
                        </span>
                      </div>
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEditRoles(group)}
                          className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-[#1e3a5f] hover:text-[#1e3a5f]"
                        >
                          Edit Roles
                        </button>
                      </div>
                    </article>
                  ))
                ) : (
                  <div className="space-y-3 px-4 py-8 text-center text-sm text-slate-500">
                    <p>
                      {hasActiveFilters
                        ? 'No role assignments match the current filters.'
                        : 'No active role assignments found.'}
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
                <table className="w-full min-w-[940px] border-collapse text-left text-sm">
                  <thead className="border-b border-[#dce2ea] bg-gradient-to-b from-[#f5f7fb] to-[#ecf0f6] text-[11px] font-medium uppercase tracking-wider text-slate-600">
                    <tr>
                      <th scope="col" className="px-4 py-3">
                        Employee ID
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Employee Name
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Assigned Roles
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
                    {isLoading && groupedAssignments.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-4 py-8 text-center text-sm text-slate-500"
                        >
                          Loading role assignments...
                        </td>
                      </tr>
                    ) : filteredAssignments.length > 0 ? (
                      filteredAssignments.map((group) => (
                        <tr
                          key={group.UserID}
                          className="transition-colors duration-150 hover:bg-[#f4f6f9]/70"
                        >
                          <td className="px-4 py-3 align-top font-mono text-xs font-semibold text-slate-900">
                            {group.UserID}
                          </td>
                          <td className="px-4 py-3 align-top text-xs font-medium text-slate-800">
                            {group.Employee_Name ?? '-'}
                          </td>
                          <td className="px-4 py-3">
                            <RoleBadgeList
                              roles={group.roles}
                              highlightedRoleId={
                                roleFilter !== 'all' ? roleFilter : undefined
                              }
                            />
                          </td>
                          <td className="px-4 py-3 align-top font-mono text-xs text-slate-600">
                            {group.latestCrBy ?? '-'}
                          </td>
                          <td className="px-4 py-3 align-top font-mono text-xs tabular-nums text-slate-600">
                            {group.latestCrDt ?? '-'}
                          </td>
                          <td className="px-4 py-3 text-right align-top">
                            <button
                              type="button"
                              onClick={() => handleOpenEditRoles(group)}
                              className="h-8 cursor-pointer rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-[#1e3a5f] hover:text-[#1e3a5f]"
                            >
                              Edit Roles
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-4 py-8 text-center text-sm text-slate-500"
                        >
                          <div className="space-y-3">
                            <p>
                              {hasActiveFilters
                                ? 'No role assignments match the current filters.'
                                : 'No active role assignments found.'}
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

            <EditUserRolesModal
              group={editingGroup}
              roleOptions={roleOptions}
              selectedRoleIds={editingRoleIds}
              modalError={editModalError}
              isSaving={isUpdatingRoles}
              onToggleRole={handleToggleEditingRole}
              onCancel={() => {
                if (!isUpdatingRoles) {
                  setEditingGroup(null);
                  setEditModalError('');
                }
              }}
              onSave={() => void handleSaveEditedRoles()}
            />
          </section>
        ) : (
          <section className="w-full px-4 py-6 sm:px-6 lg:px-8">
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-medium text-red-800"
            >
              Admin access is required to open Role Master.
            </div>
          </section>
        )
      }
    </AppShell>
  );
}

function EditUserRolesModal({
  group,
  roleOptions,
  selectedRoleIds,
  modalError,
  isSaving,
  onToggleRole,
  onCancel,
  onSave,
}: {
  group: GroupedRoleAssignment | null;
  roleOptions: RoleOption[];
  selectedRoleIds: number[];
  modalError: string;
  isSaving: boolean;
  onToggleRole: (roleId: number) => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const cancelButtonRef = useRef<HTMLButtonElement | null>(null);
  const onCancelRef = useRef(onCancel);

  useEffect(() => {
    onCancelRef.current = onCancel;
  }, [onCancel]);

  useEffect(() => {
    if (!group) {
      return;
    }

    cancelButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSaving) {
        onCancelRef.current();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [group, isSaving]);

  if (!group) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 px-4 backdrop-blur-[2px]"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSaving) {
          onCancel();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-roles-dialog-title"
        className="w-full max-w-md rounded-xl border border-slate-200 bg-gradient-to-b from-white to-[#f8fafc] p-6 shadow-xl"
      >
        <h2
          id="edit-roles-dialog-title"
          className="text-base font-semibold text-slate-900"
        >
          Update User Roles
        </h2>
        <p className="mt-1 text-xs text-slate-600">
          Select active Role Master roles for{' '}
          <span className="font-semibold text-slate-900">
            {group.Employee_Name || group.UserID}
          </span>{' '}
          (<span className="font-mono">{group.UserID}</span>).
        </p>

        {modalError ? (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
          >
            {modalError}
          </div>
        ) : null}

        <div className="mt-4 max-h-64 space-y-2 overflow-y-auto pr-1">
          {roleOptions.map((roleOption) => {
            const isChecked = selectedRoleIds.includes(roleOption.Role_ID);
            return (
              <label
                key={roleOption.Role_ID}
                className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 transition-colors ${
                  isChecked
                    ? 'border-[#1e3a5f]/40 bg-[#1e3a5f]/5 text-slate-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="text-sm font-medium">
                  {roleOption.Role_Desc}
                </span>
                <input
                  type="checkbox"
                  checked={isChecked}
                  disabled={isSaving}
                  onChange={() => onToggleRole(roleOption.Role_ID)}
                  className="h-4 w-4 rounded border-slate-300"
                />
              </label>
            );
          })}
        </div>

        {selectedRoleIds.length === 0 ? (
          <p className="mt-3 text-xs font-medium text-amber-700">
            No roles selected. Saving will deactivate all roles for this user.
          </p>
        ) : null}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            ref={cancelButtonRef}
            type="button"
            disabled={isSaving}
            onClick={onCancel}
            className="h-11 cursor-pointer rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 sm:h-9"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSaving}
            aria-busy={isSaving}
            onClick={onSave}
            className="h-11 cursor-pointer rounded-lg bg-gradient-to-b from-[#254773] to-[#193252] px-4 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all hover:from-[#1f3d63] hover:to-[#13263f] disabled:cursor-not-allowed disabled:from-transparent disabled:to-transparent disabled:bg-slate-300 disabled:text-slate-600 disabled:shadow-none sm:h-9"
          >
            {isSaving ? 'Updating...' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
}
