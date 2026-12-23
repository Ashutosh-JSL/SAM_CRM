'use client';

import { useMemo, useState } from 'react';
import CustomSelect, {
  type CustomSelectOption,
} from '@/app/components/CustomSelect';
import ExportExcelButton from '@/app/components/ExportExcelButton';
import { DateRangePicker } from '@/app/components/date-range-picker';
import {
  exportWeightEntriesExcel,
  formatExcelDateRange,
  resolveExcelFilterLabel,
} from '@/app/lib/excelExport';
import {
  formatDecimal,
  formatEmployee,
  getApprovalStatusBadgeClass,
  getEntryDifferenceBadgeClass,
  isEntryFlaggedForInstrumentation,
  isNotRequiredStatus,
  isReportingApprovalLocked,
  isReportingApprovalRequired,
  resolveEntryToleranceKg,
  splitEntryDateTime,
  type WeightEntryRecord,
} from '@/app/lib/weightEntries';

type WeightEntryGridSectionProps = {
  gridEntries: WeightEntryRecord[];
  toleranceKg: number;
  readOnly?: boolean;
  showAllEntries?: boolean;
  canSelectEntry?: (entry: WeightEntryRecord) => boolean;
  isLoading: boolean;
  isSendingApproval: boolean;
  selectedEntryIdSet: Set<number>;
  selectedCount: number;
  isAllSelected: boolean;
  selectableCount: number;
  onToggleSelectAll: () => void;
  onToggleSelectVisible?: (entryIds: number[], shouldSelect: boolean) => void;
  onToggleEntrySelection: (entry: WeightEntryRecord) => void;
  onSendForApproval: () => void;
};

const ALL_VALUE = '';
const UNASSIGNED_VALUE = '__UNASSIGNED__';

function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getNormalizedText(value: string | null | undefined): string {
  return value?.trim() || '';
}

function getEmployeeFilterKey(
  code: string | null | undefined,
  name: string | null | undefined,
): string {
  const trimmedCode = getNormalizedText(code);
  if (trimmedCode) {
    return trimmedCode.toUpperCase();
  }
  const trimmedName = getNormalizedText(name);
  if (trimmedName) {
    return `NAME:${trimmedName.toUpperCase()}`;
  }
  return UNASSIGNED_VALUE;
}

function buildDistinctTextOptions(
  values: Array<string | null | undefined>,
  allLabel: string,
  unassignedLabel = 'Unassigned',
): CustomSelectOption[] {
  const optionMap = new Map<string, string>();
  let hasUnassigned = false;

  for (const raw of values) {
    const trimmed = getNormalizedText(raw);
    if (!trimmed) {
      hasUnassigned = true;
      continue;
    }
    const key = trimmed.toUpperCase();
    if (!optionMap.has(key)) {
      optionMap.set(key, trimmed);
    }
  }

  const options: CustomSelectOption[] = [{ value: ALL_VALUE, label: allLabel }];
  const sorted = Array.from(optionMap.entries()).sort((a, b) =>
    a[1].localeCompare(b[1]),
  );
  for (const [value, label] of sorted) {
    options.push({ value, label });
  }
  if (hasUnassigned) {
    options.push({ value: UNASSIGNED_VALUE, label: unassignedLabel });
  }
  return options;
}

function buildDistinctEmployeeOptions(
  entries: Array<{
    code: string | null | undefined;
    name: string | null | undefined;
  }>,
  allLabel: string,
  unassignedLabel = 'Unassigned',
): CustomSelectOption[] {
  const optionMap = new Map<
    string,
    { label: string; hasCode: boolean; hasName: boolean }
  >();
  let hasUnassigned = false;

  for (const item of entries) {
    const key = getEmployeeFilterKey(item.code, item.name);
    if (key === UNASSIGNED_VALUE) {
      hasUnassigned = true;
      continue;
    }
    const hasCode = Boolean(getNormalizedText(item.code));
    const hasName = Boolean(getNormalizedText(item.name));
    const label = formatEmployee(item.code, item.name);
    const existing = optionMap.get(key);
    if (
      !existing ||
      (hasName && !existing.hasName) ||
      (hasCode && !existing.hasCode)
    ) {
      optionMap.set(key, { label, hasCode, hasName });
    }
  }

  const options: CustomSelectOption[] = [{ value: ALL_VALUE, label: allLabel }];
  const sorted = Array.from(optionMap.entries()).sort((a, b) =>
    a[1].label.localeCompare(b[1].label),
  );
  for (const [value, info] of sorted) {
    options.push({ value, label: info.label });
  }
  if (hasUnassigned) {
    options.push({ value: UNASSIGNED_VALUE, label: unassignedLabel });
  }
  return options;
}

function getNormalizedQualityStatus(entry: WeightEntryRecord): string | null {
  return (
    entry.QualityApprovalStatus?.trim() ||
    (entry.QualitySignBy ? 'Pending' : null)
  );
}

function getNormalizedInstrumentationStatus(
  entry: WeightEntryRecord,
): string | null {
  return entry.InstrumentationStatus?.trim() || null;
}

function QualityReviewDetails({ entry }: { entry: WeightEntryRecord }) {
  const qualityStatus = getNormalizedQualityStatus(entry);

  return (
    <div className="flex flex-col items-start gap-1 text-xs">
      <span className="font-medium text-slate-800">
        {formatEmployee(entry.QualitySignBy, entry.QualitySignByName)}
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        {qualityStatus ? (
          <span
            className={`inline-flex rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${getApprovalStatusBadgeClass(
              qualityStatus,
            )}`}
          >
            {qualityStatus}
          </span>
        ) : (
          <span className="text-[11px] text-slate-400">Not assigned</span>
        )}
      </div>
      <span
        className={`max-w-48 break-words text-[11px] ${
          entry.QualityApprovalRemark ? 'text-slate-600' : 'text-slate-400'
        }`}
      >
        Remark: {entry.QualityApprovalRemark ?? '-'}
      </span>
    </div>
  );
}

function ReportingReviewDetails({
  entry,
  reportingApprovalStatus,
  isRequired,
}: {
  entry: WeightEntryRecord;
  reportingApprovalStatus: string;
  isRequired: boolean;
}) {
  if (!isRequired) {
    const storedNotRequired = isNotRequiredStatus(entry.ReportingApprovalStatus)
      ? entry.ReportingApprovalStatus?.trim()
      : 'Not required';
    return <span className="text-xs text-slate-500">{storedNotRequired}</span>;
  }

  return (
    <div className="flex flex-col items-start gap-1 text-xs">
      <span className="font-medium text-slate-800">
        {formatEmployee(entry.ReportingEmployeeCode, entry.ReportingName)}
      </span>
      <span
        className={`inline-flex rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${getApprovalStatusBadgeClass(
          entry.ReportingApprovalStatus,
        )}`}
      >
        {reportingApprovalStatus}
      </span>
      <span
        className={`max-w-48 break-words text-[11px] ${
          entry.ReportingApprovalRemark ? 'text-slate-600' : 'text-slate-400'
        }`}
      >
        Remark: {entry.ReportingApprovalRemark ?? '-'}
      </span>
    </div>
  );
}

function InstrumentationReviewDetails({ entry }: { entry: WeightEntryRecord }) {
  const instrumentationStatus = getNormalizedInstrumentationStatus(entry);

  if (!instrumentationStatus || isNotRequiredStatus(instrumentationStatus)) {
    return (
      <span className="text-xs text-slate-500">
        {instrumentationStatus || 'Not required'}
      </span>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1 text-xs">
      <span
        className={`inline-flex rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${getApprovalStatusBadgeClass(
          instrumentationStatus,
        )}`}
      >
        {instrumentationStatus}
      </span>
      <span
        className={`max-w-48 break-words text-[11px] ${
          entry.InstrumentationRemark ? 'text-slate-600' : 'text-slate-400'
        }`}
      >
        Remark: {entry.InstrumentationRemark ?? '-'}
      </span>
      {entry.InstrumentationBy || entry.InstrumentationDt ? (
        <span className="font-mono text-[11px] tabular-nums text-slate-500">
          {formatEmployee(
            entry.InstrumentationBy,
            entry.InstrumentationByName,
          )}
          {entry.InstrumentationDt ? ` · ${entry.InstrumentationDt}` : ''}
        </span>
      ) : null}
    </div>
  );
}

export default function WeightEntryGridSection({
  gridEntries,
  toleranceKg,
  readOnly = false,
  showAllEntries = false,
  canSelectEntry,
  isLoading,
  isSendingApproval,
  selectedEntryIdSet,
  selectedCount,
  isAllSelected,
  selectableCount,
  onToggleSelectAll,
  onToggleSelectVisible,
  onToggleEntrySelection,
  onSendForApproval,
}: WeightEntryGridSectionProps) {
  const desktopColCount = readOnly ? 17 : 18;

  const [searchQuery, setSearchQuery] = useState('');
  const [startDate, setStartDate] = useState<Date | undefined>(undefined);
  const [endDate, setEndDate] = useState<Date | undefined>(undefined);
  const [shiftFilter, setShiftFilter] = useState(ALL_VALUE);
  const [workCenterFilter, setWorkCenterFilter] = useState(ALL_VALUE);
  const [functionFilter, setFunctionFilter] = useState(ALL_VALUE);
  const [enteredByFilter, setEnteredByFilter] = useState(ALL_VALUE);
  const [reportingFilter, setReportingFilter] = useState(ALL_VALUE);
  const [departmentFilter, setDepartmentFilter] = useState(ALL_VALUE);
  const [varianceFilter, setVarianceFilter] = useState(ALL_VALUE);
  const [qualityStatusFilter, setQualityStatusFilter] = useState(ALL_VALUE);
  const [reportingStatusFilter, setReportingStatusFilter] = useState(ALL_VALUE);
  const [instrumentationStatusFilter, setInstrumentationStatusFilter] =
    useState(ALL_VALUE);

  const shiftOptions = useMemo(
    () =>
      buildDistinctTextOptions(
        gridEntries.map((entry) => entry.ShiftName),
        'All shifts',
      ),
    [gridEntries],
  );

  const workCenterOptions = useMemo(
    () =>
      buildDistinctTextOptions(
        gridEntries.map((entry) => entry.WorkCenterName),
        'All work centers',
      ),
    [gridEntries],
  );

  const functionOptions = useMemo(
    () =>
      buildDistinctTextOptions(
        gridEntries.map((entry) => entry.FunctionName),
        'All functions',
      ),
    [gridEntries],
  );

  const departmentOptions = useMemo(
    () =>
      buildDistinctTextOptions(
        gridEntries.map((entry) => entry.DepartmentName),
        'All departments',
      ),
    [gridEntries],
  );

  const enteredByOptions = useMemo(
    () =>
      buildDistinctEmployeeOptions(
        gridEntries.map((entry) => ({
          code: entry.EnteredBy,
          name: entry.EnteredByName,
        })),
        'All entered by',
      ),
    [gridEntries],
  );

  const reportingOptions = useMemo(
    () =>
      buildDistinctEmployeeOptions(
        gridEntries.map((entry) => ({
          code: entry.ReportingEmployeeCode,
          name: entry.ReportingName,
        })),
        'All reporting officers',
      ),
    [gridEntries],
  );

  const varianceOptions: CustomSelectOption[] = useMemo(
    () => [
      { value: ALL_VALUE, label: 'All variance' },
      { value: 'flagged', label: 'Flagged for review' },
      { value: 'normal', label: 'Within tolerance' },
    ],
    [],
  );

  const qualityStatusOptions: CustomSelectOption[] = useMemo(
    () => [
      { value: ALL_VALUE, label: 'All quality status' },
      { value: 'Pending', label: 'Pending' },
      { value: 'Approved', label: 'Approved' },
      { value: 'Rejected', label: 'Rejected' },
      { value: UNASSIGNED_VALUE, label: 'Not assigned' },
    ],
    [],
  );

  const reportingStatusOptions: CustomSelectOption[] = useMemo(
    () => [
      { value: ALL_VALUE, label: 'All reporting status' },
      { value: 'Pending', label: 'Pending' },
      { value: 'Approved', label: 'Approved' },
      { value: 'Rejected', label: 'Rejected' },
      { value: UNASSIGNED_VALUE, label: 'Not required' },
    ],
    [],
  );

  const instrumentationStatusOptions: CustomSelectOption[] = useMemo(
    () => [
      { value: ALL_VALUE, label: 'All instrumentation' },
      { value: 'Pending', label: 'Pending' },
      { value: 'Rectified', label: 'Rectified' },
      { value: UNASSIGNED_VALUE, label: 'Not required' },
    ],
    [],
  );

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (searchQuery.trim()) count += 1;
    if (startDate || endDate) count += 1;
    if (shiftFilter) count += 1;
    if (workCenterFilter) count += 1;
    if (functionFilter) count += 1;
    if (enteredByFilter) count += 1;
    if (reportingFilter) count += 1;
    if (departmentFilter) count += 1;
    if (varianceFilter) count += 1;
    if (qualityStatusFilter) count += 1;
    if (reportingStatusFilter) count += 1;
    if (instrumentationStatusFilter) count += 1;
    return count;
  }, [
    departmentFilter,
    endDate,
    enteredByFilter,
    functionFilter,
    instrumentationStatusFilter,
    qualityStatusFilter,
    reportingFilter,
    reportingStatusFilter,
    searchQuery,
    shiftFilter,
    startDate,
    varianceFilter,
    workCenterFilter,
  ]);

  const filteredEntries = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    let startKey = startDate ? toLocalDateKey(startDate) : '';
    let endKey = endDate ? toLocalDateKey(endDate) : '';
    if (startKey && endKey && startKey > endKey) {
      const temp = startKey;
      startKey = endKey;
      endKey = temp;
    }

    return gridEntries.filter((entry) => {
      if (startKey || endKey) {
        const entryDateKey = splitEntryDateTime(entry.EntryDate).date;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(entryDateKey)) {
          return false;
        }
        if (startKey && entryDateKey < startKey) {
          return false;
        }
        if (endKey && entryDateKey > endKey) {
          return false;
        }
      }

      if (shiftFilter) {
        const shiftKey =
          getNormalizedText(entry.ShiftName).toUpperCase() || UNASSIGNED_VALUE;
        if (shiftKey !== shiftFilter) {
          return false;
        }
      }

      if (workCenterFilter) {
        const workCenterKey =
          getNormalizedText(entry.WorkCenterName).toUpperCase() ||
          UNASSIGNED_VALUE;
        if (workCenterKey !== workCenterFilter) {
          return false;
        }
      }

      if (functionFilter) {
        const functionKey =
          getNormalizedText(entry.FunctionName).toUpperCase() || UNASSIGNED_VALUE;
        if (functionKey !== functionFilter) {
          return false;
        }
      }

      if (departmentFilter) {
        const departmentKey =
          getNormalizedText(entry.DepartmentName).toUpperCase() ||
          UNASSIGNED_VALUE;
        if (departmentKey !== departmentFilter) {
          return false;
        }
      }

      if (enteredByFilter) {
        if (
          getEmployeeFilterKey(entry.EnteredBy, entry.EnteredByName) !==
          enteredByFilter
        ) {
          return false;
        }
      }

      if (reportingFilter) {
        if (
          getEmployeeFilterKey(
            entry.ReportingEmployeeCode,
            entry.ReportingName,
          ) !== reportingFilter
        ) {
          return false;
        }
      }

      if (varianceFilter) {
        const highVariance = isEntryFlaggedForInstrumentation(entry);
        if (varianceFilter === 'flagged' && !highVariance) {
          return false;
        }
        if (varianceFilter === 'normal' && highVariance) {
          return false;
        }
      }

      if (qualityStatusFilter) {
        const qualityStatus =
          getNormalizedQualityStatus(entry) ?? UNASSIGNED_VALUE;
        if (qualityStatus !== qualityStatusFilter) {
          return false;
        }
      }

      if (reportingStatusFilter) {
        const requiresReportingApproval = isReportingApprovalRequired(
          entry,
          toleranceKg,
        );
        const reportingStatus = requiresReportingApproval
          ? entry.ReportingApprovalStatus?.trim() || 'Pending'
          : UNASSIGNED_VALUE;
        if (reportingStatus !== reportingStatusFilter) {
          return false;
        }
      }

      if (instrumentationStatusFilter) {
        const rawStatus = getNormalizedInstrumentationStatus(entry);
        const instrumentationStatus =
          !rawStatus || isNotRequiredStatus(rawStatus)
            ? UNASSIGNED_VALUE
            : rawStatus;
        if (instrumentationStatus !== instrumentationStatusFilter) {
          return false;
        }
      }

      if (normalizedQuery) {
        const haystack = [
          `#${entry.EntryID}`,
          String(entry.EntryID),
          entry.EntryDate,
          entry.ShiftName,
          entry.WorkCenterName,
          entry.FunctionName,
          entry.EnteredBy,
          entry.EnteredByName,
          entry.DepartmentName,
          entry.ReportingEmployeeCode,
          entry.ReportingName,
          entry.OperationSignBy,
          entry.OperationSignByName,
          entry.QualitySignBy,
          entry.QualitySignByName,
          entry.QualityApprovalRemark,
          entry.ReportingApprovalRemark,
          entry.InstrumentationRemark,
          entry.CrBy,
          entry.CrByName,
          entry.Remark,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        if (!haystack.includes(normalizedQuery)) {
          return false;
        }
      }

      return true;
    });
  }, [
    departmentFilter,
    endDate,
    enteredByFilter,
    functionFilter,
    gridEntries,
    instrumentationStatusFilter,
    qualityStatusFilter,
    reportingFilter,
    reportingStatusFilter,
    searchQuery,
    shiftFilter,
    startDate,
    toleranceKg,
    varianceFilter,
    workCenterFilter,
  ]);

  const clearAllFilters = () => {
    setSearchQuery('');
    setStartDate(undefined);
    setEndDate(undefined);
    setShiftFilter(ALL_VALUE);
    setWorkCenterFilter(ALL_VALUE);
    setFunctionFilter(ALL_VALUE);
    setEnteredByFilter(ALL_VALUE);
    setReportingFilter(ALL_VALUE);
    setDepartmentFilter(ALL_VALUE);
    setVarianceFilter(ALL_VALUE);
    setQualityStatusFilter(ALL_VALUE);
    setReportingStatusFilter(ALL_VALUE);
    setInstrumentationStatusFilter(ALL_VALUE);
  };

  const visibleSelectableIds = useMemo(
    () =>
      filteredEntries
        .filter((entry) => {
          const requiresReportingApproval = isReportingApprovalRequired(
            entry,
            toleranceKg,
          );
          const isApprovalLocked = isReportingApprovalLocked(
            entry.ReportingApprovalStatus,
          );
          const isSelectableByUser = canSelectEntry
            ? canSelectEntry(entry)
            : true;
          return (
            requiresReportingApproval &&
            !isApprovalLocked &&
            isSelectableByUser
          );
        })
        .map((entry) => entry.EntryID),
    [canSelectEntry, filteredEntries, toleranceKg],
  );

  const effectiveSelectableCount = onToggleSelectVisible
    ? visibleSelectableIds.length
    : selectableCount;
  const effectiveIsAllSelected = onToggleSelectVisible
    ? visibleSelectableIds.length > 0 &&
      visibleSelectableIds.every((entryId) => selectedEntryIdSet.has(entryId))
    : isAllSelected;
  const handleToggleSelectAll = () => {
    if (onToggleSelectVisible) {
      onToggleSelectVisible(visibleSelectableIds, !effectiveIsAllSelected);
      return;
    }
    onToggleSelectAll();
  };

  return (
    <section className="mt-6 w-full overflow-hidden rounded-xl border border-[#dce2ea] bg-gradient-to-b from-white to-[#fafcfe] shadow-xs">
      <div className="flex flex-col gap-3 border-b border-[#dce2ea] bg-gradient-to-b from-white to-[#f8fafc] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Weight Entries
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            {readOnly || showAllEntries
              ? 'Latest 100 entries recorded across all users'
              : 'Latest 100 entries recorded by you in the system'}
          </p>
        </div>
        {!readOnly ? (
          <div className="flex flex-wrap items-center gap-2.5">
            {effectiveSelectableCount > 0 ? (
              <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 md:hidden">
                <input
                  type="checkbox"
                  checked={effectiveIsAllSelected}
                  onChange={handleToggleSelectAll}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Select All
              </label>
            ) : null}
            <span className="rounded-md border border-slate-200 bg-[#f0f3f7] px-2.5 py-1.5 font-mono text-xs font-medium text-slate-700">
              Selected: {selectedCount}
            </span>
            <button
              type="button"
              disabled={isSendingApproval || selectedCount === 0}
              aria-busy={isSendingApproval}
              onClick={onSendForApproval}
              className="h-11 flex-1 cursor-pointer rounded-lg bg-gradient-to-b from-[#254773] to-[#193252] px-4 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all duration-150 hover:from-[#1f3d63] hover:to-[#13263f] disabled:cursor-not-allowed disabled:from-transparent disabled:to-transparent disabled:bg-slate-300 disabled:text-slate-600 disabled:shadow-none sm:h-9 sm:flex-none"
            >
              {isSendingApproval ? 'Sending...' : 'Send for Reporting Approval'}
            </button>
          </div>
        ) : (
          <span className="rounded-md border border-slate-200 bg-[#f0f3f7] px-2.5 py-1 font-mono text-xs font-medium text-slate-600">
            {activeFilterCount > 0
              ? `${filteredEntries.length} of ${gridEntries.length} records`
              : `${gridEntries.length} records`}
          </span>
        )}
      </div>

      {/* Filter toolbar */}
      <div className="space-y-3 border-b border-[#dce2ea] bg-gradient-to-b from-[#f6f8fc] to-[#eef2f7] px-4 py-3.5 sm:px-5">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <div>
            <label
              htmlFor="weight-grid-search"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-600"
            >
              Search
            </label>
            <div className="relative">
              <svg
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z"
                />
              </svg>
              <input
                id="weight-grid-search"
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search ID, user, remark..."
                aria-label="Search weight entries"
                className="h-11 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-8 text-base text-slate-900 outline-none transition-colors placeholder:text-slate-400 hover:border-slate-300 focus:border-[#1e3a5f] focus:ring-2 focus:ring-[#1e3a5f]/15 sm:h-9 sm:text-xs"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="weight-grid-date-range"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-600"
            >
              Date Range
            </label>
            <DateRangePicker
              id="weight-grid-date-range"
              startDate={startDate}
              endDate={endDate}
              onRangeChange={(nextStart, nextEnd) => {
                setStartDate(nextStart);
                setEndDate(nextEnd);
              }}
              placeholder="All dates"
            />
          </div>

          <div>
            <label
              htmlFor="weight-grid-shift"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-600"
            >
              Shift
            </label>
            <CustomSelect
              id="weight-grid-shift"
              ariaLabel="Filter by shift"
              options={shiftOptions}
              value={shiftFilter}
              onChange={setShiftFilter}
              placeholder="All shifts"
            />
          </div>

          <div>
            <label
              htmlFor="weight-grid-work-center"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-600"
            >
              Work Center
            </label>
            <CustomSelect
              id="weight-grid-work-center"
              ariaLabel="Filter by work center"
              options={workCenterOptions}
              value={workCenterFilter}
              onChange={setWorkCenterFilter}
              placeholder="All work centers"
            />
          </div>

          <div>
            <label
              htmlFor="weight-grid-entered-by"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-600"
            >
              Entered By
            </label>
            <CustomSelect
              id="weight-grid-entered-by"
              ariaLabel="Filter by entered by"
              options={enteredByOptions}
              value={enteredByFilter}
              onChange={setEnteredByFilter}
              placeholder="All entered by"
              minMenuWidth={240}
            />
          </div>

          <div>
            <label
              htmlFor="weight-grid-reporting-officer"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-600"
            >
              Reporting Officer
            </label>
            <CustomSelect
              id="weight-grid-reporting-officer"
              ariaLabel="Filter by reporting officer"
              options={reportingOptions}
              value={reportingFilter}
              onChange={setReportingFilter}
              placeholder="All reporting officers"
              minMenuWidth={240}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <div>
            <label
              htmlFor="weight-grid-function"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-600"
            >
              Function
            </label>
            <CustomSelect
              id="weight-grid-function"
              ariaLabel="Filter by function"
              options={functionOptions}
              value={functionFilter}
              onChange={setFunctionFilter}
              placeholder="All functions"
            />
          </div>

          <div>
            <label
              htmlFor="weight-grid-department"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-600"
            >
              Department
            </label>
            <CustomSelect
              id="weight-grid-department"
              ariaLabel="Filter by department"
              options={departmentOptions}
              value={departmentFilter}
              onChange={setDepartmentFilter}
              placeholder="All departments"
            />
          </div>

          <div>
            <label
              htmlFor="weight-grid-variance"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-600"
            >
              Variance
            </label>
            <CustomSelect
              id="weight-grid-variance"
              ariaLabel="Filter by variance"
              options={varianceOptions}
              value={varianceFilter}
              onChange={setVarianceFilter}
              placeholder="All variance"
            />
          </div>

          <div>
            <label
              htmlFor="weight-grid-quality-status"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-600"
            >
              Quality Status
            </label>
            <CustomSelect
              id="weight-grid-quality-status"
              ariaLabel="Filter by quality approval status"
              options={qualityStatusOptions}
              value={qualityStatusFilter}
              onChange={setQualityStatusFilter}
              placeholder="All quality status"
            />
          </div>

          <div>
            <label
              htmlFor="weight-grid-reporting-status"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-600"
            >
              Reporting Status
            </label>
            <CustomSelect
              id="weight-grid-reporting-status"
              ariaLabel="Filter by reporting approval status"
              options={reportingStatusOptions}
              value={reportingStatusFilter}
              onChange={setReportingStatusFilter}
              placeholder="All reporting status"
            />
          </div>

          <div>
            <label
              htmlFor="weight-grid-instrumentation"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-600"
            >
              Instrumentation
            </label>
            <CustomSelect
              id="weight-grid-instrumentation"
              ariaLabel="Filter by instrumentation status"
              options={instrumentationStatusOptions}
              value={instrumentationStatusFilter}
              onChange={setInstrumentationStatusFilter}
              placeholder="All instrumentation"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-slate-600">
            <span>
              Showing{' '}
              <span className="font-mono font-semibold text-slate-900">
                {filteredEntries.length}
              </span>{' '}
              of{' '}
              <span className="font-mono font-semibold text-slate-900">
                {gridEntries.length}
              </span>{' '}
              {gridEntries.length === 1 ? 'entry' : 'entries'}
            </span>
            {activeFilterCount > 0 ? (
              <span className="inline-flex items-center rounded-md bg-[#1e3a5f]/10 px-2 py-0.5 text-[11px] font-medium text-[#1e3a5f]">
                {activeFilterCount}{' '}
                {activeFilterCount === 1 ? 'filter' : 'filters'} active
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeFilterCount > 0 ? (
              <button
                type="button"
                onClick={clearAllFilters}
                className="h-8 cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-[#1e3a5f] hover:text-[#1e3a5f]"
              >
                Clear filters
              </button>
            ) : null}
            <ExportExcelButton
              count={filteredEntries.length}
              onClick={() =>
                exportWeightEntriesExcel(filteredEntries, toleranceKg, {
                  reportTitle: showAllEntries
                    ? 'Weight Entries (All Users)'
                    : 'Weight Entries',
                  totalCount: gridEntries.length,
                  filters: [
                    {
                      label: 'Date Range',
                      value: formatExcelDateRange(startDate, endDate),
                    },
                    {
                      label: 'Shift',
                      value: resolveExcelFilterLabel(shiftOptions, shiftFilter),
                    },
                    {
                      label: 'Work Center',
                      value: resolveExcelFilterLabel(
                        workCenterOptions,
                        workCenterFilter,
                      ),
                    },
                    {
                      label: 'Function',
                      value: resolveExcelFilterLabel(
                        functionOptions,
                        functionFilter,
                      ),
                    },
                    {
                      label: 'Entered By',
                      value: resolveExcelFilterLabel(
                        enteredByOptions,
                        enteredByFilter,
                      ),
                    },
                    {
                      label: 'Reporting Officer',
                      value: resolveExcelFilterLabel(
                        reportingOptions,
                        reportingFilter,
                      ),
                    },
                    {
                      label: 'Department',
                      value: resolveExcelFilterLabel(
                        departmentOptions,
                        departmentFilter,
                      ),
                    },
                    {
                      label: 'Variance',
                      value: resolveExcelFilterLabel(
                        varianceOptions,
                        varianceFilter,
                      ),
                    },
                    {
                      label: 'Quality Status',
                      value: resolveExcelFilterLabel(
                        qualityStatusOptions,
                        qualityStatusFilter,
                      ),
                    },
                    {
                      label: 'Reporting Status',
                      value: resolveExcelFilterLabel(
                        reportingStatusOptions,
                        reportingStatusFilter,
                      ),
                    },
                    {
                      label: 'Instrumentation',
                      value: resolveExcelFilterLabel(
                        instrumentationStatusOptions,
                        instrumentationStatusFilter,
                      ),
                    },
                    { label: 'Search', value: searchQuery.trim() },
                  ],
                })
              }
            />
          </div>
        </div>
      </div>

      {/* Mobile card list (prevents forced horizontal table scrolling on narrow screens) */}
      <div className="divide-y divide-slate-200 md:hidden">
        {isLoading && gridEntries.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-slate-500">
            Loading weight entries...
          </p>
        ) : filteredEntries.length > 0 ? (
          filteredEntries.map((entry) => {
            const reportingApprovalStatus =
              entry.ReportingApprovalStatus ?? 'Pending';
            const requiresReportingApproval = isReportingApprovalRequired(
              entry,
              toleranceKg,
            );
            const isApprovalLocked = isReportingApprovalLocked(
              entry.ReportingApprovalStatus,
            );
            const isSelectableByUser = canSelectEntry
              ? canSelectEntry(entry)
              : true;
            const isSelectionDisabled =
              isApprovalLocked ||
              !requiresReportingApproval ||
              !isSelectableByUser;
            const selectionTitle = !requiresReportingApproval
              ? 'Reporting approval not required (within tolerance)'
              : isApprovalLocked
                ? 'Already sent for approval'
                : !isSelectableByUser
                  ? 'Only the entry creator can send this entry for approval'
                  : undefined;
            const entryToleranceKg = resolveEntryToleranceKg(entry, toleranceKg);
            const entryDateTime = splitEntryDateTime(entry.EntryDate);

            return (
              <article key={entry.EntryID} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    {!readOnly ? (
                      <input
                        type="checkbox"
                        aria-label={`Select entry ${entry.EntryID}`}
                        checked={selectedEntryIdSet.has(entry.EntryID)}
                        disabled={isSelectionDisabled}
                        title={selectionTitle}
                        onChange={() => onToggleEntrySelection(entry)}
                        className="h-5 w-5 rounded border-slate-300 disabled:opacity-40"
                      />
                    ) : null}
                    <div>
                      <p className="font-mono text-xs font-semibold text-slate-900">
                        #{entry.EntryID} · {entryDateTime.date}
                      </p>
                      <p className="font-mono text-[11px] tabular-nums text-slate-500">
                        Time: {entryDateTime.time}
                      </p>
                      <p className="text-xs text-slate-600">
                        Shift {entry.ShiftName ?? '-'} ·{' '}
                        {entry.WorkCenterName ?? '-'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-[#f4f6f9]/80 p-2.5 sm:grid-cols-4">
                  <div>
                    <p className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                      Standard
                    </p>
                    <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-slate-900">
                      {formatDecimal(entry.StandardWeight)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                      Observed
                    </p>
                    <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-slate-900">
                      {formatDecimal(entry.ActualWeight)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                      Tolerance
                    </p>
                    <p className="mt-0.5 font-mono text-xs font-medium tabular-nums text-slate-700">
                      ±{formatDecimal(entryToleranceKg)} kg
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                      Difference
                    </p>
                    <span
                      title={`Compared against ±${formatDecimal(entryToleranceKg)} kg tolerance.`}
                      className={`mt-0.5 inline-flex rounded px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums ring-1 ring-inset ${getEntryDifferenceBadgeClass(
                        entry,
                        toleranceKg,
                      )}`}
                    >
                      {formatDecimal(entry.WeightDifference)}
                    </span>
                  </div>
                </div>

                <dl className="grid grid-cols-1 gap-1.5 text-xs text-slate-600">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Entered By</dt>
                    <dd className="text-right font-medium text-slate-800">
                      {formatEmployee(entry.EnteredBy, entry.EnteredByName)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Operation</dt>
                    <dd className="text-right text-slate-800">
                      {formatEmployee(
                        entry.OperationSignBy,
                        entry.OperationSignByName,
                      )}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Created By</dt>
                    <dd className="text-right text-slate-800">
                      {entry.CrByName || entry.CrBy || '-'}
                    </dd>
                  </div>
                  {entry.Remark ? (
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Entry Remark</dt>
                      <dd className="text-right text-slate-700">
                        {entry.Remark}
                      </dd>
                    </div>
                  ) : null}
                </dl>

                {/* Sequential review tracks: Quality -> Reporting -> Instrumentation */}
                <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-[#f4f6f9]/60">
                  <div className="p-2.5">
                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      1. Quality
                    </p>
                    <QualityReviewDetails entry={entry} />
                  </div>
                  <div className="space-y-2 p-2.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      2. Reporting
                    </p>
                    <ReportingReviewDetails
                      entry={entry}
                      reportingApprovalStatus={reportingApprovalStatus}
                      isRequired={requiresReportingApproval}
                    />
                  </div>
                  <div className="p-2.5">
                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      3. Instrumentation
                    </p>
                    <InstrumentationReviewDetails entry={entry} />
                  </div>
                </div>
              </article>
            );
          })
        ) : (
          <p className="px-4 py-8 text-center text-sm text-slate-500">
            {gridEntries.length > 0
              ? 'No weight entries match the selected filters.'
              : 'No weight entries found.'}
          </p>
        )}
      </div>

      {/* Desktop end-to-end table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[1520px] border-collapse text-left text-sm">
          <thead className="border-b border-[#dce2ea] bg-gradient-to-b from-[#f5f7fb] to-[#ecf0f6] text-[11px] font-medium uppercase tracking-wider text-slate-600">
            <tr>
              {!readOnly ? (
                <th scope="col" className="w-12 px-4 py-3">
                  <input
                    type="checkbox"
                    aria-label="Select all weight entries"
                    checked={effectiveIsAllSelected}
                    disabled={effectiveSelectableCount === 0}
                    onChange={handleToggleSelectAll}
                    className="h-4 w-4 cursor-pointer rounded border-slate-300 disabled:cursor-not-allowed"
                  />
                </th>
              ) : null}
              <th scope="col" className="px-4 py-3">
                Entry ID
              </th>
              <th scope="col" className="px-4 py-3">
                Date
              </th>
              <th scope="col" className="px-4 py-3">
                Time
              </th>
              <th scope="col" className="px-4 py-3">
                Shift
              </th>
              <th scope="col" className="px-4 py-3">
                Work Center
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                Standard
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                Observed
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                Tolerance
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                Difference
              </th>
              <th scope="col" className="px-4 py-3">
                Entered By
              </th>
              <th scope="col" className="px-4 py-3">
                Department
              </th>
              <th scope="col" className="px-4 py-3">
                Operation
              </th>
              <th scope="col" className="px-4 py-3">
                Quality
              </th>
              <th scope="col" className="px-4 py-3">
                Reporting
              </th>
              <th scope="col" className="px-4 py-3">
                Instrumentation
              </th>
              <th scope="col" className="px-4 py-3">
                Created By
              </th>
              <th scope="col" className="px-4 py-3">
                Remark
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading && gridEntries.length === 0 ? (
              <tr>
                <td
                  colSpan={desktopColCount}
                  className="px-4 py-8 text-center text-sm text-slate-500"
                >
                  Loading weight entries...
                </td>
              </tr>
            ) : filteredEntries.length > 0 ? (
              filteredEntries.map((entry) => {
                const reportingApprovalStatus =
                  entry.ReportingApprovalStatus ?? 'Pending';
                const requiresReportingApproval = isReportingApprovalRequired(
                  entry,
                  toleranceKg,
                );
                const isApprovalLocked = isReportingApprovalLocked(
                  entry.ReportingApprovalStatus,
                );
                const isSelectableByUser = canSelectEntry
                  ? canSelectEntry(entry)
                  : true;
                const isSelectionDisabled =
                  isApprovalLocked ||
                  !requiresReportingApproval ||
                  !isSelectableByUser;
                const selectionTitle = !requiresReportingApproval
                  ? 'Reporting approval not required (within tolerance)'
                  : isApprovalLocked
                    ? 'Already sent for approval'
                    : !isSelectableByUser
                      ? 'Only the entry creator can send this entry for approval'
                      : undefined;
                const entryToleranceKg = resolveEntryToleranceKg(
                  entry,
                  toleranceKg,
                );
                const entryDateTime = splitEntryDateTime(entry.EntryDate);

                return (
                  <tr
                    key={entry.EntryID}
                    className="align-top transition-colors duration-150 hover:bg-[#f4f6f9]/70"
                  >
                    {!readOnly ? (
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Select entry ${entry.EntryID}`}
                          checked={selectedEntryIdSet.has(entry.EntryID)}
                          disabled={isSelectionDisabled}
                          title={selectionTitle}
                          onChange={() => onToggleEntrySelection(entry)}
                          className="h-4 w-4 cursor-pointer rounded border-slate-300 disabled:cursor-not-allowed disabled:opacity-40"
                        />
                      </td>
                    ) : null}
                    <td className="px-4 py-3 font-mono text-xs font-semibold tabular-nums text-slate-900">
                      #{entry.EntryID}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums whitespace-nowrap text-slate-700">
                      {entryDateTime.date}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums whitespace-nowrap text-slate-700">
                      {entryDateTime.time}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700">
                      {entry.ShiftName ?? '-'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {entry.WorkCenterName ?? '-'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                      {formatDecimal(entry.StandardWeight)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                      {formatDecimal(entry.ActualWeight)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap text-slate-600">
                      ±{formatDecimal(entryToleranceKg)} kg
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        title={`Compared against ±${formatDecimal(entryToleranceKg)} kg tolerance.`}
                        className={`inline-flex min-w-18 justify-end rounded-md px-2 py-0.5 font-mono text-xs font-semibold tabular-nums ring-1 ring-inset ${getEntryDifferenceBadgeClass(
                          entry,
                          toleranceKg,
                        )}`}
                      >
                        {formatDecimal(entry.WeightDifference)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {formatEmployee(entry.EnteredBy, entry.EnteredByName)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {entry.DepartmentName ?? '-'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {formatEmployee(
                        entry.OperationSignBy,
                        entry.OperationSignByName,
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <QualityReviewDetails entry={entry} />
                    </td>
                    <td className="px-4 py-3">
                      <ReportingReviewDetails
                        entry={entry}
                        reportingApprovalStatus={reportingApprovalStatus}
                        isRequired={requiresReportingApproval}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <InstrumentationReviewDetails entry={entry} />
                    </td>
                    <td
                      title={
                        entry.CrBy ? `Employee ID: ${entry.CrBy}` : undefined
                      }
                      className="px-4 py-3 text-xs text-slate-700"
                    >
                      {entry.CrByName || entry.CrBy || '-'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {entry.Remark ?? '-'}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td
                  colSpan={desktopColCount}
                  className="px-4 py-8 text-center text-sm text-slate-500"
                >
                  {gridEntries.length > 0
                    ? 'No weight entries match the selected filters.'
                    : 'No weight entries found.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
