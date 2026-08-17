'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import AppShell from './components/AppShell';

type Shift = {
  ShiftID: number;
  ShiftName: string | null;
};

type WorkCenter = {
  WorkCenterID: number;
  WorkCenterName: string | null;
};

type Employee = {
  EmployeeID: string;
  EmployeeName: string | null;
  Role: string | null;
};

type WeightEntryRecord = {
  EntryID: number;
  EntryDate: string | null;
  ShiftName: string | null;
  WorkCenterName: string | null;
  StandardWeight: number | string | null;
  ActualWeight: number | string | null;
  WeightDifference: number | string | null;
  EnteredBy: string | null;
  EnteredByName: string | null;
  DepartmentName: string | null;
  ReportingEmployeeCode: string | null;
  ReportingName: string | null;
  OperationSignBy: string | null;
  OperationSignByName: string | null;
  QualitySignBy: string | null;
  QualitySignByName: string | null;
  Remark: string | null;
  CrBy: string | null;
  ReportingApprovalStatus?: string | null;
};

type MasterDataResponse = {
  success?: boolean;
  message?: string;
  shifts?: Shift[];
  workCenters?: WorkCenter[];
  employees?: Employee[];
};

type WeightEntriesResponse = {
  success?: boolean;
  message?: string;
  entries?: WeightEntryRecord[];
};

type ApiResponse = {
  success?: boolean;
  message?: string;
  entryId?: number;
};

type PopupState = {
  title: string;
  message: string;
  tone: 'success' | 'error';
};

type WeightEntryForm = {
  entryDate: string;
  shiftId: string;
  workCenterId: string;
  standardWeight: string;
  actualWeight: string;
  operationSignBy: string;
  qualitySignBy: string;
  remark: string;
};

const today = new Date().toISOString().slice(0, 10);

const emptyForm: WeightEntryForm = {
  entryDate: today,
  shiftId: '',
  workCenterId: '',
  standardWeight: '',
  actualWeight: '',
  operationSignBy: '',
  qualitySignBy: '',
  remark: '',
};

function formatEmployee(employeeId: string | null, employeeName: string | null) {
  return [employeeName, employeeId].filter(Boolean).join(' - ') || '-';
}

function formatDecimal(value: number | string | null) {
  if (value === null || value === undefined || value === '') {
    return '-';
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed.toFixed(2) : String(value);
}

function getWeightDifferenceState(value: number | string | null) {
  if (value === null || value === undefined || value === '') {
    return 'empty';
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    return 'empty';
  }

  return Math.abs(parsed) > 10 ? 'high' : 'normal';
}

function getWeightDifferenceInputClass(value: number | string | null) {
  const state = getWeightDifferenceState(value);

  if (state === 'high') {
    return 'border-red-300 bg-red-50 text-red-700 ring-1 ring-red-100';
  }

  if (state === 'normal') {
    return 'border-emerald-300 bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100';
  }

  return 'border-slate-200 bg-slate-50 text-slate-600';
}

function getWeightDifferenceBadgeClass(value: number | string | null) {
  const state = getWeightDifferenceState(value);

  if (state === 'high') {
    return 'bg-red-50 text-red-700 ring-red-200';
  }

  if (state === 'normal') {
    return 'bg-emerald-50 text-emerald-700 ring-emerald-200';
  }

  return 'bg-slate-50 text-slate-600 ring-slate-200';
}

function getApprovalStatusBadgeClass(status: string | null | undefined) {
  if (status === 'Approved') {
    return 'bg-emerald-50 text-emerald-700 ring-emerald-200';
  }

  if (status === 'Rejected') {
    return 'bg-red-50 text-red-700 ring-red-200';
  }

  if (status === 'Pending') {
    return 'bg-[#fff5dc] text-[#6f4b00] ring-[#f6dda0]';
  }

  return 'bg-slate-50 text-slate-600 ring-slate-200';
}

function isReportingApprovalLocked(status: string | null | undefined) {
  return status === 'Pending' || status === 'Approved' || status === 'Rejected';
}

export default function Home() {
  const [form, setForm] = useState<WeightEntryForm>(emptyForm);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [workCenters, setWorkCenters] = useState<WorkCenter[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [entries, setEntries] = useState<WeightEntryRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSavingEntry, setIsSavingEntry] = useState(false);
  const [isSendingApproval, setIsSendingApproval] = useState(false);
  const [selectedEntryIds, setSelectedEntryIds] = useState<number[]>([]);
  const [reportingApprovalDrafts, setReportingApprovalDrafts] = useState<
    Record<number, string>
  >({});
  const [entryMessage, setEntryMessage] = useState('');
  const [entryError, setEntryError] = useState('');
  const [popup, setPopup] = useState<PopupState | null>(null);

  const loadWorkspaceData = async () => {
    setIsLoading(true);
    setEntryError('');

    try {
      const [masterResponse, entriesResponse] = await Promise.all([
        fetch('/api/master-data'),
        fetch('/api/weight-entries'),
      ]);
      const masterData = (await masterResponse.json()) as MasterDataResponse;
      const entriesData =
        (await entriesResponse.json()) as WeightEntriesResponse;

      if (!masterResponse.ok) {
        throw new Error(masterData.message ?? 'Unable to load master data.');
      }

      if (!entriesResponse.ok) {
        throw new Error(entriesData.message ?? 'Unable to load weight entries.');
      }

      setShifts(masterData.shifts ?? []);
      setWorkCenters(masterData.workCenters ?? []);
      setEmployees(masterData.employees ?? []);
      setEntries(entriesData.entries ?? []);
      setSelectedEntryIds((current) => {
        const selectableIds = new Set(
          (entriesData.entries ?? [])
            .filter(
              (entry) =>
                !isReportingApprovalLocked(entry.ReportingApprovalStatus),
            )
            .map((entry) => entry.EntryID),
        );
        return current.filter((entryId) => selectableIds.has(entryId));
      });
    } catch (error) {
      setEntryError(
        error instanceof Error ? error.message : 'Unable to load page data.',
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;

    async function loadInitialData() {
      setIsLoading(true);
      setEntryError('');

      try {
        const [masterResponse, entriesResponse] = await Promise.all([
          fetch('/api/master-data'),
          fetch('/api/weight-entries'),
        ]);
        const masterData = (await masterResponse.json()) as MasterDataResponse;
        const entriesData =
          (await entriesResponse.json()) as WeightEntriesResponse;

        if (!masterResponse.ok) {
          throw new Error(masterData.message ?? 'Unable to load master data.');
        }

        if (!entriesResponse.ok) {
          throw new Error(
            entriesData.message ?? 'Unable to load weight entries.',
          );
        }

        if (!ignore) {
          setShifts(masterData.shifts ?? []);
          setWorkCenters(masterData.workCenters ?? []);
          setEmployees(masterData.employees ?? []);
          setEntries(entriesData.entries ?? []);
        }
      } catch (error) {
        if (!ignore) {
          setEntryError(
            error instanceof Error ? error.message : 'Unable to load page data.',
          );
        }
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    }

    loadInitialData();

    return () => {
      ignore = true;
    };
  }, []);

  const selectedShift = useMemo(
    () => shifts.find((shift) => String(shift.ShiftID) === form.shiftId),
    [form.shiftId, shifts],
  );

  const selectedWorkCenter = useMemo(
    () =>
      workCenters.find(
        (workCenter) => String(workCenter.WorkCenterID) === form.workCenterId,
      ),
    [form.workCenterId, workCenters],
  );

  const weightDifference = useMemo(() => {
    const standard = Number(form.standardWeight);
    const actual = Number(form.actualWeight);

    if (!Number.isFinite(standard) || !Number.isFinite(actual)) {
      return '';
    }

    return (standard - actual).toFixed(2);
  }, [form.actualWeight, form.standardWeight]);

  const visibleEntryIds = useMemo(
    () =>
      entries
        .filter(
          (entry) => !isReportingApprovalLocked(entry.ReportingApprovalStatus),
        )
        .map((entry) => entry.EntryID),
    [entries],
  );

  const selectedEntryIdSet = useMemo(
    () => new Set(selectedEntryIds),
    [selectedEntryIds],
  );

  const isAllSelected =
    visibleEntryIds.length > 0 &&
    visibleEntryIds.every((entryId) => selectedEntryIdSet.has(entryId));

  const selectedReportingApprovalEntries = useMemo(
    () =>
      entries.filter(
        (entry) =>
          selectedEntryIdSet.has(entry.EntryID) &&
          !isReportingApprovalLocked(entry.ReportingApprovalStatus),
      ),
    [entries, selectedEntryIdSet],
  );

  const pendingReportingApprovalCount = useMemo(
    () =>
      entries.filter(
        (entry) =>
          entry.ReportingApprovalStatus === 'Pending',
      ).length,
    [entries],
  );

  const updateField =
    (field: keyof WeightEntryForm) =>
    (
      event: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) => {
      setForm((current) => ({ ...current, [field]: event.target.value }));
    };

  return (
    <AppShell pageTitle="Weight Entries">
      {(user) => {
        const currentEmployeeCode = user.employeeCode || user.userId || '';
        const reportingApprovalEntries = entries.filter(
          (entry) =>
            Boolean(currentEmployeeCode) &&
            entry.ReportingEmployeeCode === currentEmployeeCode,
        );
        const isReportingApprovalView = reportingApprovalEntries.length > 0;
        const gridEntries = isReportingApprovalView
          ? reportingApprovalEntries
          : entries;

        const toggleEntrySelection = (entry: WeightEntryRecord) => {
          if (isReportingApprovalLocked(entry.ReportingApprovalStatus)) {
            return;
          }

          setSelectedEntryIds((current) =>
            current.includes(entry.EntryID)
              ? current.filter(
                  (selectedEntryId) => selectedEntryId !== entry.EntryID,
                )
              : [...current, entry.EntryID],
          );
        };

        const toggleSelectAll = () => {
          setSelectedEntryIds((current) => {
            if (isAllSelected) {
              return current.filter(
                (selectedEntryId) => !visibleEntryIds.includes(selectedEntryId),
              );
            }

            return Array.from(new Set([...current, ...visibleEntryIds]));
          });
        };

        const handleSendForApproval = async () => {
          if (selectedReportingApprovalEntries.length === 0) {
            setEntryError('Select at least one entry for reporting approval.');
            setEntryMessage('');
            return;
          }

          const selectedEntries = entries.filter((entry) =>
            selectedEntryIdSet.has(entry.EntryID),
          );
          const submittedEntries = selectedEntries.filter((entry) =>
            isReportingApprovalLocked(entry.ReportingApprovalStatus),
          );

          if (submittedEntries.length > 0) {
            setEntryError(
              'Rows already pending, approved, or rejected cannot be sent for approval again.',
            );
            setEntryMessage('');
            setSelectedEntryIds((current) =>
              current.filter((entryId) =>
                entries.some(
                  (entry) =>
                    entry.EntryID === entryId &&
                    !isReportingApprovalLocked(entry.ReportingApprovalStatus),
                ),
              ),
            );
            return;
          }

          const entriesWithoutReporting = selectedEntries.filter(
            (entry) => !entry.ReportingEmployeeCode,
          );

          if (entriesWithoutReporting.length > 0) {
            setEntryError(
              'Reporting employee code is missing for one or more selected entries.',
            );
            setEntryMessage('');
            return;
          }

          const reportingEmployeeCodes = Array.from(
            new Set(
              selectedEntries
                .map((entry) => entry.ReportingEmployeeCode?.trim())
                .filter((code): code is string => Boolean(code)),
            ),
          );
          const reportingEmployeeName =
            reportingEmployeeCodes.length === 1
              ? selectedEntries.find(
                  (entry) =>
                    entry.ReportingEmployeeCode === reportingEmployeeCodes[0],
                )?.ReportingName ?? ''
              : '';

          setEntryError('');
          setEntryMessage('');
          setIsSendingApproval(true);

          try {
            const response = await fetch('/api/weight-entries/approval', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                entryIds: selectedEntries.map((entry) => entry.EntryID),
                approvalFor: 'reporting',
                sendToRole: 'Reporting',
                reportingEmployeeCodes,
                reportingEmployeeName,
              }),
            });

            const data = (await response.json()) as ApiResponse;

            if (!response.ok) {
              setEntryError(
                data.message ?? 'Unable to send entries for reporting approval.',
              );
              return;
            }

            setEntries((current) =>
              current.map((entry) =>
                selectedEntryIdSet.has(entry.EntryID)
                  ? {
                      ...entry,
                      ReportingApprovalStatus: 'Pending',
                    }
                  : entry,
              ),
            );
            const successMessage =
              data.message ??
              `${selectedEntries.length} selected entr${
                selectedEntries.length === 1 ? 'y' : 'ies'
              } sent for reporting approval.`;

            setEntryMessage('');
            setPopup({
              title: 'Approval Request Sent',
              message: successMessage,
              tone: 'success',
            });
            setSelectedEntryIds([]);
            await loadWorkspaceData();
          } catch {
            setEntryError(
              'Could not reach the approval service. Please try again.',
            );
          } finally {
            setIsSendingApproval(false);
          }
        };

        const getReportingApprovalValue = (entry: WeightEntryRecord) =>
          reportingApprovalDrafts[entry.EntryID] ??
          (entry.ReportingApprovalStatus === 'Approved' ||
          entry.ReportingApprovalStatus === 'Rejected'
            ? entry.ReportingApprovalStatus
            : 'Approved');

        const updateReportingApprovalDraft = (
          entryId: number,
          approvalStatus: string,
        ) => {
          setReportingApprovalDrafts((current) => ({
            ...current,
            [entryId]: approvalStatus,
          }));
        };

        const handleSaveReportingApproval = async (entry: WeightEntryRecord) => {
          const approvalStatus = getReportingApprovalValue(entry);

          setEntryError('');
          setEntryMessage('');
          setIsSendingApproval(true);

          try {
            const response = await fetch('/api/weight-entries/approval', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                entryIds: [entry.EntryID],
                approvalFor: 'reporting',
                sendToRole: 'Reporting',
                reportingEmployeeCodes: entry.ReportingEmployeeCode
                  ? [entry.ReportingEmployeeCode]
                  : [],
                reportingEmployeeName: entry.ReportingName ?? '',
                approvalStatus,
              }),
            });

            const data = (await response.json()) as ApiResponse;

            if (!response.ok) {
              setEntryError(
                data.message ?? 'Unable to save reporting approval status.',
              );
              return;
            }

            setEntries((current) =>
              current.map((currentEntry) =>
                currentEntry.EntryID === entry.EntryID
                  ? {
                      ...currentEntry,
                      ReportingApprovalStatus: approvalStatus,
                    }
                  : currentEntry,
              ),
            );
            setReportingApprovalDrafts((current) => {
              const next = { ...current };
              delete next[entry.EntryID];
              return next;
            });
            await loadWorkspaceData();
            const successMessage =
              data.message ??
              `Entry ${entry.EntryID} marked as ${approvalStatus}.`;

            setEntryMessage('');
            setPopup({
              title: 'Approval Updated',
              message: successMessage,
              tone: 'success',
            });
          } catch {
            setEntryError(
              'Could not reach the approval service. Please try again.',
            );
          } finally {
            setIsSendingApproval(false);
          }
        };

        const handleSubmit = async (event: React.FormEvent) => {
          event.preventDefault();
          setEntryError('');
          setEntryMessage('');
          setIsSavingEntry(true);

          try {
            const response = await fetch('/api/weight-entries', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                ...form,
              }),
            });

            const data = (await response.json()) as ApiResponse;

            if (!response.ok) {
              setEntryError(data.message ?? 'Unable to save the weight entry.');
              return;
            }

            setEntryMessage(
              data.entryId
                ? `Weight entry ${data.entryId} saved successfully.`
                : data.message ?? 'Weight entry saved successfully.',
            );
            setForm(emptyForm);
            await loadWorkspaceData();
          } catch {
            setEntryError(
              'Could not reach the weight entry service. Please try again.',
            );
          } finally {
            setIsSavingEntry(false);
          }
        };

        return (
          <section className="w-full bg-[#f5f8f7] px-3 py-6 sm:px-5 lg:px-8">
            {popup ? (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4">
                <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-5 shadow-[0_24px_80px_rgba(15,23,42,0.24)]">
                  <h2
                    className={`text-lg font-semibold ${
                      popup.tone === 'success'
                        ? 'text-[#123c35]'
                        : 'text-red-700'
                    }`}
                  >
                    {popup.title}
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-slate-700">
                    {popup.message}
                  </p>
                  <div className="mt-5 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setPopup(null)}
                      className="h-10 rounded-md bg-[#123c35] px-4 text-sm font-semibold text-white shadow-lg shadow-[#123c35]/15 transition hover:bg-[#0f302b] focus:outline-none focus:ring-4 focus:ring-[#f4b942]/35"
                    >
                      OK
                    </button>
                  </div>
                </div>
              </div>
            ) : null}

            {!isReportingApprovalView ? (
              <div className="mb-6 overflow-hidden rounded-lg border border-[#c7e5df] bg-white shadow-[0_20px_70px_rgba(15,23,42,0.10)]">
              <div className="border-b border-[#d9ece8] bg-[#123c35] px-5 py-5 text-white">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-semibold">
                    Weight Entry Workspace
                  </h2>
                  <p className="mt-1 text-sm text-white/75">
                    Capture observed weight, review variance, and route entries for reporting approval.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href="/role-master"
                    className="rounded-md border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/20 focus:outline-none focus:ring-4 focus:ring-white/20"
                  >
                    Role Master
                  </Link>
                  <span className="rounded-md border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white">
                    Entries: {entries.length}
                  </span>
                  <span className="rounded-md border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white">
                    Employees: {employees.length}
                  </span>
                  {selectedShift ? (
                    <span className="rounded-md border border-[#f6dda0] bg-[#fff5dc] px-3 py-2 text-xs font-semibold text-[#6f4b00]">
                      {selectedShift.ShiftName}
                    </span>
                  ) : null}
                  {selectedWorkCenter ? (
                    <span className="rounded-md border border-[#f6dda0] bg-[#fff5dc] px-3 py-2 text-xs font-semibold text-[#6f4b00]">
                      {selectedWorkCenter.WorkCenterName}
                    </span>
                  ) : null}
                </div>
              </div>
              </div>
              <div className="grid gap-3 bg-white px-5 py-4 sm:grid-cols-3">
                <div className="rounded-lg border border-slate-200 bg-[#f8faf9] px-4 py-3">
                  <p className="text-xs font-semibold uppercase text-slate-500">
                    Total Entries
                  </p>
                  <p className="mt-1 text-2xl font-bold text-slate-950">
                    {entries.length}
                  </p>
                </div>
                <div className="rounded-lg border border-[#c7e5df] bg-[#e9f5f3] px-4 py-3">
                  <p className="text-xs font-semibold uppercase text-[#35665e]">
                    Pending Reporting
                  </p>
                  <p className="mt-1 text-2xl font-bold text-[#123c35]">
                    {pendingReportingApprovalCount}
                  </p>
                </div>
                <div className="rounded-lg border border-[#f6dda0] bg-[#fff5dc] px-4 py-3">
                  <p className="text-xs font-semibold uppercase text-[#87620b]">
                    Active Employees
                  </p>
                  <p className="mt-1 text-2xl font-bold text-[#6f4b00]">
                    {employees.length}
                  </p>
                </div>
              </div>
            </div>
            ) : null}

            {entryError ? (
              <p className="mb-5 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {entryError}
              </p>
            ) : null}

            {entryMessage ? (
              <p className="mb-5 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                {entryMessage}
              </p>
            ) : null}

            {!isReportingApprovalView ? (
              <form
                onSubmit={handleSubmit}
                className="rounded-lg border border-slate-200 bg-white p-5 shadow-[0_18px_60px_rgba(15,23,42,0.10)] sm:p-6"
              >
                <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-slate-700">
                      Entry Date
                    </span>
                    <input
                      type="date"
                      required
                      value={form.entryDate}
                      onChange={updateField('entryDate')}
                      className="h-11 w-full rounded-md border border-slate-300 px-3 outline-none transition focus:border-[#1b8484] focus:ring-4 focus:ring-[#1b8484]/15"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-slate-700">
                      Shift
                    </span>
                    <select
                      required
                      disabled={isLoading}
                      value={form.shiftId}
                      onChange={updateField('shiftId')}
                      className="h-11 w-full rounded-md border border-slate-300 bg-white px-3 outline-none transition focus:border-[#1b8484] focus:ring-4 focus:ring-[#1b8484]/15 disabled:bg-slate-100"
                    >
                      <option value="">
                        {isLoading ? 'Loading shifts...' : 'Select shift'}
                      </option>
                      {shifts.map((shift) => (
                        <option key={shift.ShiftID} value={shift.ShiftID}>
                          {shift.ShiftName}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-slate-700">
                      Work Center
                    </span>
                    <select
                      required
                      disabled={isLoading}
                      value={form.workCenterId}
                      onChange={updateField('workCenterId')}
                      className="h-11 w-full rounded-md border border-slate-300 bg-white px-3 outline-none transition focus:border-[#1b8484] focus:ring-4 focus:ring-[#1b8484]/15 disabled:bg-slate-100"
                    >
                      <option value="">
                        {isLoading
                          ? 'Loading work centers...'
                          : 'Select work center'}
                      </option>
                      {workCenters.map((workCenter) => (
                        <option
                          key={workCenter.WorkCenterID}
                          value={workCenter.WorkCenterID}
                        >
                          {workCenter.WorkCenterName}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-slate-700">
                      Department
                    </span>
                    <input
                      type="text"
                      readOnly
                      value={user.department || 'Not available'}
                      className="h-11 w-full rounded-md border border-slate-200 bg-slate-50 px-3 text-slate-700 outline-none"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-slate-700">
                      Reporting Name
                    </span>
                    <input
                      type="text"
                      readOnly
                      value={user.reportingName || 'Not available'}
                      className="h-11 w-full rounded-md border border-slate-200 bg-slate-50 px-3 text-slate-700 outline-none"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-slate-700">
                      Standard Weight
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={form.standardWeight}
                      onChange={updateField('standardWeight')}
                      className="h-11 w-full rounded-md border border-slate-300 px-3 outline-none transition focus:border-[#1b8484] focus:ring-4 focus:ring-[#1b8484]/15"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-slate-700">
                      Observed Weight
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={form.actualWeight}
                      onChange={updateField('actualWeight')}
                      className="h-11 w-full rounded-md border border-slate-300 px-3 outline-none transition focus:border-[#1b8484] focus:ring-4 focus:ring-[#1b8484]/15"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-slate-700">
                      Weight Difference (Standard - Observed)
                    </span>
                    <input
                      type="text"
                      readOnly
                      value={weightDifference}
                      className={`h-11 w-full rounded-md border px-3 font-semibold transition ${getWeightDifferenceInputClass(
                        weightDifference,
                      )}`}
                    />
                  </label>

                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-slate-700">
                      Operation Sign By
                    </span>
                    <select
                      disabled={isLoading}
                      value={form.operationSignBy}
                      onChange={updateField('operationSignBy')}
                      className="h-11 w-full rounded-md border border-slate-300 bg-white px-3 outline-none transition focus:border-[#1b8484] focus:ring-4 focus:ring-[#1b8484]/15 disabled:bg-slate-100"
                    >
                      <option value="">Select employee</option>
                      {employees.map((employee) => (
                        <option
                          key={employee.EmployeeID}
                          value={employee.EmployeeID}
                        >
                          {formatEmployee(
                            employee.EmployeeID,
                            employee.EmployeeName,
                          )}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-slate-700">
                      Quality Sign By
                    </span>
                    <select
                      disabled={isLoading}
                      value={form.qualitySignBy}
                      onChange={updateField('qualitySignBy')}
                      className="h-11 w-full rounded-md border border-slate-300 bg-white px-3 outline-none transition focus:border-[#1b8484] focus:ring-4 focus:ring-[#1b8484]/15 disabled:bg-slate-100"
                    >
                      <option value="">Select employee</option>
                      {employees.map((employee) => (
                        <option
                          key={employee.EmployeeID}
                          value={employee.EmployeeID}
                        >
                          {formatEmployee(
                            employee.EmployeeID,
                            employee.EmployeeName,
                          )}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="mt-5 block">
                  <span className="mb-2 block text-sm font-medium text-slate-700">
                    Remark
                  </span>
                  <textarea
                    rows={4}
                    maxLength={255}
                    value={form.remark}
                    onChange={updateField('remark')}
                    className="w-full resize-none rounded-md border border-slate-300 px-3 py-3 outline-none transition focus:border-[#1b8484] focus:ring-4 focus:ring-[#1b8484]/15"
                  />
                </label>

                <div className="mt-6 flex justify-end">
                  <button
                    type="submit"
                    disabled={isSavingEntry || isLoading}
                    className="h-11 rounded-md bg-[#123c35] px-5 text-sm font-semibold text-white shadow-lg shadow-[#123c35]/15 transition hover:bg-[#0f302b] focus:outline-none focus:ring-4 focus:ring-[#f4b942]/35 disabled:cursor-not-allowed disabled:bg-slate-400"
                  >
                    {isSavingEntry ? 'Saving...' : 'Save Weight Entry'}
                  </button>
                </div>
              </form>
            ) : null}

            <section className="mt-8 rounded-lg border border-slate-200 bg-white p-5 shadow-[0_18px_60px_rgba(15,23,42,0.10)]">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">
                    {isReportingApprovalView
                      ? 'Reporting Approval Grid'
                      : 'Weight Entry Grid'}
                  </h2>
                  <span className="text-xs font-semibold text-slate-500">
                    {isReportingApprovalView
                      ? 'Approval records'
                      : 'Latest 100 records'}
                  </span>
                </div>
                {!isReportingApprovalView ? (
                  <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
                    Selected: {selectedReportingApprovalEntries.length}
                  </span>
                  <button
                    type="button"
                    disabled={
                      isSendingApproval ||
                      selectedReportingApprovalEntries.length === 0
                    }
                    onClick={handleSendForApproval}
                    className="h-10 rounded-md bg-[#123c35] px-4 text-xs font-semibold text-white shadow-lg shadow-[#123c35]/15 transition hover:bg-[#0f302b] focus:outline-none focus:ring-4 focus:ring-[#f4b942]/35 disabled:cursor-not-allowed disabled:bg-slate-400"
                  >
                    {isSendingApproval
                      ? 'Sending...'
                      : 'Send for Reporting Approval'}
                  </button>
                </div>
                ) : null}
              </div>
              <div className="overflow-x-auto rounded-md border border-slate-200">
                <table
                  className={`w-full border-collapse text-left text-sm ${
                    isReportingApprovalView ? 'min-w-[1160px]' : 'min-w-[1540px]'
                  }`}
                >
                  <thead className="bg-[#f8faf9] text-xs uppercase text-slate-500">
                    <tr>
                      {!isReportingApprovalView ? (
                        <th className="w-12 px-4 py-3 font-semibold">
                        <input
                          type="checkbox"
                          aria-label="Select all weight entries"
                          checked={isAllSelected}
                          disabled={entries.length === 0}
                          onChange={toggleSelectAll}
                          className="h-4 w-4 rounded border-slate-300 text-[#123c35] focus:ring-[#1b8484]"
                        />
                      </th>
                      ) : null}
                      <th className="px-4 py-3 font-semibold">Entry ID</th>
                      <th className="px-4 py-3 font-semibold">Date</th>
                      <th className="px-4 py-3 font-semibold">Shift</th>
                      <th className="px-4 py-3 font-semibold">Work Center</th>
                      <th className="px-4 py-3 text-right font-semibold">
                        Standard
                      </th>
                      <th className="px-4 py-3 text-right font-semibold">
                        Observed
                      </th>
                      <th className="px-4 py-3 text-right font-semibold">
                        Difference
                      </th>
                      <th className="px-4 py-3 font-semibold">Entered By</th>
                      <th className="px-4 py-3 font-semibold">Department</th>
                      <th className="px-4 py-3 font-semibold">
                        Reporting ID / Name
                      </th>
                      {isReportingApprovalView ? (
                        <th className="px-4 py-3 font-semibold">Status</th>
                      ) : null}
                      {!isReportingApprovalView ? (
                        <>
                          <th className="px-4 py-3 font-semibold">
                            Operation
                          </th>
                          <th className="px-4 py-3 font-semibold">Quality</th>
                        </>
                      ) : null}
                      <th className="px-4 py-3 font-semibold">
                        {isReportingApprovalView ? 'Update Approval' : 'Approval'}
                      </th>
                      {!isReportingApprovalView ? (
                        <>
                          <th className="px-4 py-3 font-semibold">
                            Created By
                          </th>
                          <th className="px-4 py-3 font-semibold">Remark</th>
                        </>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {gridEntries.length > 0 ? (
                      gridEntries.map((entry) => {
                        const canReviewReportingApproval =
                          Boolean(currentEmployeeCode) &&
                          entry.ReportingEmployeeCode === currentEmployeeCode;
                        const reportingApprovalStatus =
                          entry.ReportingApprovalStatus ?? 'Not sent';
                        const hasApprovalDecision =
                          entry.ReportingApprovalStatus === 'Approved' ||
                          entry.ReportingApprovalStatus === 'Rejected';
                        const isApprovalLocked = isReportingApprovalLocked(
                          entry.ReportingApprovalStatus,
                        );

                        return (
                        <tr
                          key={entry.EntryID}
                          className="transition hover:bg-[#f8faf9]"
                        >
                          {!isReportingApprovalView ? (
                            <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              aria-label={`Select entry ${entry.EntryID}`}
                              checked={selectedEntryIdSet.has(entry.EntryID)}
                              disabled={isApprovalLocked}
                              title={
                                isApprovalLocked
                                  ? 'Already sent for approval'
                                  : undefined
                              }
                              onChange={() => toggleEntrySelection(entry)}
                              className="h-4 w-4 rounded border-slate-300 text-[#123c35] focus:ring-[#1b8484] disabled:cursor-not-allowed disabled:opacity-40"
                            />
                          </td>
                          ) : null}
                          <td className="px-4 py-3 font-semibold text-slate-800">
                            {entry.EntryID}
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            {entry.EntryDate ?? '-'}
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            {entry.ShiftName ?? '-'}
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            {entry.WorkCenterName ?? '-'}
                          </td>
                          <td className="px-4 py-3 text-right text-slate-700">
                            {formatDecimal(entry.StandardWeight)}
                          </td>
                          <td className="px-4 py-3 text-right text-slate-700">
                            {formatDecimal(entry.ActualWeight)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <span
                              className={`inline-flex min-w-20 justify-end rounded-md px-2.5 py-1 text-xs font-bold ring-1 ${getWeightDifferenceBadgeClass(
                                entry.WeightDifference,
                              )}`}
                            >
                              {formatDecimal(entry.WeightDifference)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            {formatEmployee(
                              entry.EnteredBy,
                              entry.EnteredByName,
                            )}
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            {entry.DepartmentName ?? '-'}
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            {formatEmployee(
                              entry.ReportingEmployeeCode,
                              entry.ReportingName,
                            )}
                          </td>
                          {isReportingApprovalView ? (
                            <td className="px-4 py-3 text-slate-700">
                              <span
                                className={`inline-flex rounded-md px-2.5 py-1 text-xs font-bold ring-1 ${getApprovalStatusBadgeClass(
                                  entry.ReportingApprovalStatus,
                                )}`}
                              >
                                {reportingApprovalStatus}
                              </span>
                            </td>
                          ) : null}
                          {!isReportingApprovalView ? (
                            <>
                              <td className="px-4 py-3 text-slate-700">
                            {formatEmployee(
                              entry.OperationSignBy,
                              entry.OperationSignByName,
                            )}
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            {formatEmployee(
                              entry.QualitySignBy,
                              entry.QualitySignByName,
                            )}
                          </td>
                            </>
                          ) : null}
                          <td className="px-4 py-3 text-slate-700">
                            {canReviewReportingApproval ? (
                              <div className="flex min-w-72 items-center gap-2">
                                <select
                                  value={getReportingApprovalValue(entry)}
                                  onChange={(event) =>
                                    updateReportingApprovalDraft(
                                      entry.EntryID,
                                      event.target.value,
                                    )
                                  }
                                  className="h-10 min-w-36 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 outline-none transition focus:border-[#1b8484] focus:ring-4 focus:ring-[#1b8484]/15"
                                >
                                  <option value="Approved">Approved</option>
                                  <option value="Rejected">Rejected</option>
                                </select>
                                <button
                                  type="button"
                                  disabled={isSendingApproval}
                                  onClick={() =>
                                    handleSaveReportingApproval(entry)
                                  }
                                  className="h-10 rounded-md bg-[#123c35] px-4 text-xs font-semibold text-white shadow-lg shadow-[#123c35]/15 transition hover:bg-[#0f302b] focus:outline-none focus:ring-4 focus:ring-[#f4b942]/35 disabled:cursor-not-allowed disabled:bg-slate-400"
                                >
                                  {hasApprovalDecision ? 'Update' : 'Submit'}
                                </button>
                              </div>
                            ) : (
                              <span
                                className={`inline-flex rounded-md px-2.5 py-1 text-xs font-bold ring-1 ${getApprovalStatusBadgeClass(
                                  entry.ReportingApprovalStatus,
                                )}`}
                              >
                                {reportingApprovalStatus}
                              </span>
                            )}
                          </td>
                          {!isReportingApprovalView ? (
                            <>
                              <td className="px-4 py-3 text-slate-700">
                            {entry.CrBy ?? '-'}
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            {entry.Remark ?? '-'}
                          </td>
                            </>
                          ) : null}
                        </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td
                          colSpan={isReportingApprovalView ? 12 : 16}
                          className="px-4 py-6 text-center text-slate-500"
                        >
                          No weight entries found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </section>
        );
      }}
    </AppShell>
  );
}
