export type Shift = {
  ShiftID: number;
  ShiftName: string | null;
};

export type WorkCenter = {
  WorkCenterID: number;
  WorkCenterName: string | null;
};

export type Employee = {
  EmployeeID: string;
  EmployeeName: string | null;
  Role: string | null;
};

export type WeightEntryRecord = {
  EntryID: number;
  EntryDate: string | null;
  ShiftName: string | null;
  WorkCenterName: string | null;
  FunctionName?: string | null;
  StandardWeight: number | string | null;
  ActualWeight: number | string | null;
  WeightDifference: number | string | null;
  ToleranceKg?: number | string | null;
  EnteredBy: string | null;
  EnteredByName: string | null;
  DepartmentName: string | null;
  ReportingEmployeeCode: string | null;
  ReportingName: string | null;
  OperationSignBy: string | null;
  OperationSignByName: string | null;
  QualitySignBy: string | null;
  QualitySignByName: string | null;
  QualitySignTime?: string | null;
  Remark: string | null;
  CrBy: string | null;
  CrByName?: string | null;
  ReportingApprovalStatus?: string | null;
  ReportingApprovalBy?: string | null;
  ReportingApprovalDt?: string | null;
  ReportingApprovalRemark?: string | null;
  QualityApprovalStatus?: string | null;
  QualityApprovalBy?: string | null;
  QualityApprovalDt?: string | null;
  QualityApprovalRemark?: string | null;
  InstrumentationStatus?: string | null;
  InstrumentationRemark?: string | null;
  InstrumentationBy?: string | null;
  InstrumentationByName?: string | null;
  InstrumentationDt?: string | null;
};

export type WeightEntryForm = {
  entryDate: string;
  shiftId: string;
  workCenterId: string;
  standardWeight: string;
  actualWeight: string;
  operationSignBy: string;
  qualitySignBy: string;
  remark: string;
};

export function getLocalTodayDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getLocalTodayDateTime(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function getLocalDateTimeWithSeconds(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

export type ShiftCode = 'A' | 'B' | 'C';

export function getShiftCodeForDate(date: Date = new Date()): ShiftCode {
  const hour = date.getHours();
  if (hour >= 6 && hour < 14) {
    return 'A';
  }
  if (hour >= 14 && hour < 22) {
    return 'B';
  }
  return 'C';
}

export function getShiftTimeRangeLabel(code: ShiftCode): string {
  if (code === 'A') {
    return '06:00 AM – 02:00 PM';
  }
  if (code === 'B') {
    return '02:00 PM – 10:00 PM';
  }
  return '10:00 PM – 06:00 AM';
}

export function findShiftByCode(
  shifts: Shift[],
  code: ShiftCode,
): Shift | undefined {
  const target = code.toUpperCase();
  return shifts.find((shift) => {
    const name = (shift.ShiftName ?? '').trim().toUpperCase();
    if (!name) {
      return false;
    }
    return (
      name === target ||
      name === `SHIFT ${target}` ||
      name === `${target} SHIFT` ||
      new RegExp(`^${target}(?:\\b|\\s|-)`).test(name) ||
      new RegExp(`\\bSHIFT\\s+${target}\\b`).test(name)
    );
  });
}

export function createEmptyWeightEntryForm(): WeightEntryForm {
  return {
    entryDate: getLocalDateTimeWithSeconds(),
    shiftId: '',
    workCenterId: '',
    standardWeight: '',
    actualWeight: '',
    operationSignBy: '',
    qualitySignBy: '',
    remark: '',
  };
}

export function formatEmployee(
  employeeId: string | null | undefined,
  employeeName: string | null | undefined,
) {
  return [employeeName, employeeId].filter(Boolean).join(' - ') || '-';
}

export function splitEntryDateTime(value: string | null | undefined): {
  date: string;
  time: string;
} {
  const trimmed = value?.trim();
  if (!trimmed) {
    return { date: '-', time: '-' };
  }

  const match = trimmed.match(
    /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2})?)$/,
  );
  if (match) {
    return { date: match[1], time: match[2] };
  }

  return { date: trimmed, time: '-' };
}

export function formatDecimal(value: number | string | null) {
  if (value === null || value === undefined || value === '') {
    return '-';
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed.toFixed(2) : String(value);
}

export const HIGH_VARIANCE_THRESHOLD_KG = 10;

function normalizeToleranceThreshold(toleranceKg: number): number {
  return Number.isFinite(toleranceKg) && toleranceKg > 0
    ? toleranceKg
    : HIGH_VARIANCE_THRESHOLD_KG;
}

function getWeightDifferenceState(
  value: number | string | null,
  toleranceKg = HIGH_VARIANCE_THRESHOLD_KG,
) {
  if (value === null || value === undefined || value === '') {
    return 'empty';
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    return 'empty';
  }

  const limit = normalizeToleranceThreshold(toleranceKg);
  return Math.abs(parsed) >= limit ? 'high' : 'normal';
}

export function isHighVarianceWeight(
  value: number | string | null | undefined,
  toleranceKg = HIGH_VARIANCE_THRESHOLD_KG,
) {
  return getWeightDifferenceState(value ?? null, toleranceKg) === 'high';
}

export function isEntryFlaggedForInstrumentation(
  entry: Pick<WeightEntryRecord, 'InstrumentationStatus'>,
) {
  const status = entry.InstrumentationStatus?.trim();
  return status === 'Pending' || status === 'Rectified';
}

export function getWeightDifferenceInputClass(
  value: number | string | null,
  toleranceKg = HIGH_VARIANCE_THRESHOLD_KG,
) {
  const state = getWeightDifferenceState(value, toleranceKg);

  if (state === 'high') {
    return 'border-red-200 bg-red-50/70 text-red-700';
  }

  if (state === 'normal') {
    return 'border-emerald-200 bg-emerald-50/70 text-emerald-800';
  }

  return 'border-slate-200 bg-slate-50/80 text-slate-600';
}

export function getWeightDifferenceBadgeClass(
  value: number | string | null,
  toleranceKg = HIGH_VARIANCE_THRESHOLD_KG,
) {
  const state = getWeightDifferenceState(value, toleranceKg);

  if (state === 'high') {
    return 'bg-red-50 text-red-700 ring-red-200/80';
  }

  if (state === 'normal') {
    return 'bg-emerald-50 text-emerald-800 ring-emerald-200/80';
  }

  return 'bg-slate-50 text-slate-600 ring-slate-200/80';
}

export function getSavedEntryDifferenceBadgeClass(
  value: number | string | null,
  isFlaggedForInstrumentation: boolean,
) {
  if (value === null || value === undefined || value === '') {
    return 'bg-slate-50 text-slate-600 ring-slate-200/80';
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return 'bg-slate-50 text-slate-600 ring-slate-200/80';
  }

  if (isFlaggedForInstrumentation) {
    return 'bg-red-50 text-red-700 ring-red-200/80';
  }

  return 'bg-emerald-50 text-emerald-800 ring-emerald-200/80';
}

/** Resolves the tolerance threshold recorded for an entry, falling back safely for legacy rows. */
export function resolveEntryToleranceKg(
  entry: Pick<
    WeightEntryRecord,
    'ToleranceKg' | 'ReportingApprovalStatus' | 'InstrumentationStatus'
  >,
  fallbackToleranceKg = HIGH_VARIANCE_THRESHOLD_KG,
): number {
  const storedTolerance = Number(entry.ToleranceKg);
  if (
    entry.ToleranceKg !== null &&
    entry.ToleranceKg !== undefined &&
    entry.ToleranceKg !== '' &&
    Number.isFinite(storedTolerance) &&
    storedTolerance > 0
  ) {
    return storedTolerance;
  }

  for (const statusText of [
    entry.ReportingApprovalStatus,
    entry.InstrumentationStatus,
  ]) {
    const match = statusText?.match(
      /below tolerance\s*-\s*([0-9]+(?:\.[0-9]+)?)\s*kg/i,
    );
    if (match) {
      const parsed = Number(match[1]);
      if (Number.isFinite(parsed) && parsed > 0) {
        return parsed;
      }
    }
  }

  return normalizeToleranceThreshold(fallbackToleranceKg);
}

/** Determines the WeightDifference badge colour using the entry's saved live tolerance. */
export function getEntryDifferenceBadgeClass(
  entry: Pick<
    WeightEntryRecord,
    | 'WeightDifference'
    | 'ToleranceKg'
    | 'ReportingApprovalStatus'
    | 'InstrumentationStatus'
  >,
  fallbackToleranceKg = HIGH_VARIANCE_THRESHOLD_KG,
) {
  const hasStoredTolerance =
    entry.ToleranceKg !== null &&
    entry.ToleranceKg !== undefined &&
    entry.ToleranceKg !== '' &&
    Number.isFinite(Number(entry.ToleranceKg)) &&
    Number(entry.ToleranceKg) > 0;

  if (hasStoredTolerance) {
    return getWeightDifferenceBadgeClass(
      entry.WeightDifference,
      Number(entry.ToleranceKg),
    );
  }

  if (isEntryFlaggedForInstrumentation(entry)) {
    return 'bg-red-50 text-red-700 ring-red-200/80';
  }

  return getWeightDifferenceBadgeClass(
    entry.WeightDifference,
    resolveEntryToleranceKg(entry, fallbackToleranceKg),
  );
}

export function getApprovalStatusBadgeClass(status: string | null | undefined) {
  if (status === 'Approved' || status === 'Rectified') {
    return 'bg-emerald-50 text-emerald-800 ring-emerald-200/80';
  }

  if (status === 'Rejected') {
    return 'bg-red-50 text-red-700 ring-red-200/80';
  }

  if (status === 'Pending') {
    return 'bg-amber-50 text-amber-800 ring-amber-200/80';
  }

  return 'bg-slate-50 text-slate-600 ring-slate-200/80';
}

export function isNotRequiredStatus(status: string | null | undefined) {
  return Boolean(status?.trim().toLowerCase().startsWith('not required'));
}

export function isReportingApprovalLocked(status: string | null | undefined) {
  return (
    status === 'Pending' ||
    status === 'Approved' ||
    status === 'Rejected' ||
    isNotRequiredStatus(status)
  );
}

export function isReportingApprovalRequired(
  entry: Pick<
    WeightEntryRecord,
    | 'WeightDifference'
    | 'StandardWeight'
    | 'ActualWeight'
    | 'ReportingApprovalStatus'
  >,
  toleranceKg = HIGH_VARIANCE_THRESHOLD_KG,
): boolean {
  const status = entry.ReportingApprovalStatus?.trim();
  if (status === 'Pending' || status === 'Approved' || status === 'Rejected') {
    return true;
  }

  if (isNotRequiredStatus(status)) {
    return false;
  }

  const rawDiff = entry.WeightDifference;
  let diff =
    rawDiff !== null && rawDiff !== undefined && rawDiff !== ''
      ? Number(rawDiff)
      : NaN;

  if (!Number.isFinite(diff)) {
    const standard = Number(entry.StandardWeight);
    const actual = Number(entry.ActualWeight);
    diff =
      Number.isFinite(standard) && Number.isFinite(actual)
        ? standard - actual
        : NaN;
  }

  if (!Number.isFinite(diff)) {
    return false;
  }

  return Math.abs(diff) >= normalizeToleranceThreshold(toleranceKg);
}

export const FILTER_ALL_VALUE = '';
export const FILTER_UNASSIGNED_VALUE = '__UNASSIGNED__';

export type FilterOption = {
  value: string;
  label: string;
};

/** Formats a Date object as YYYY-MM-DD in the user's local timezone. */
export function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Normalizes start/end dates into ordered YYYY-MM-DD bounds. */
export function normalizeDateRangeKeys(
  startDate: Date | undefined,
  endDate: Date | undefined,
): { startKey: string; endKey: string } {
  let startKey = startDate ? toLocalDateKey(startDate) : '';
  let endKey = endDate ? toLocalDateKey(endDate) : '';
  if (startKey && endKey && startKey > endKey) {
    [startKey, endKey] = [endKey, startKey];
  }
  return { startKey, endKey };
}

/** Returns true when an entry date falls within the inclusive YYYY-MM-DD bounds. */
export function matchesEntryDateRange(
  entryDate: string | null | undefined,
  startKey: string,
  endKey: string,
): boolean {
  if (!startKey && !endKey) {
    return true;
  }
  const entryDateKey = splitEntryDateTime(entryDate).date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entryDateKey)) {
    return false;
  }
  if (startKey && entryDateKey < startKey) {
    return false;
  }
  if (endKey && entryDateKey > endKey) {
    return false;
  }
  return true;
}

/** Builds deduplicated, sorted CustomSelect options from entry text values. */
export function buildDistinctTextOptions(
  values: Array<string | null | undefined>,
  allLabel: string,
  unassignedLabel = 'Unassigned',
): FilterOption[] {
  const optionMap = new Map<string, string>();
  let hasUnassigned = false;

  for (const raw of values) {
    const trimmed = raw?.trim() || '';
    if (!trimmed) {
      hasUnassigned = true;
      continue;
    }
    const key = trimmed.toUpperCase();
    if (!optionMap.has(key)) {
      optionMap.set(key, trimmed);
    }
  }

  const options: FilterOption[] = [{ value: FILTER_ALL_VALUE, label: allLabel }];
  const sorted = Array.from(optionMap.entries()).sort((a, b) =>
    a[1].localeCompare(b[1]),
  );
  for (const [value, label] of sorted) {
    options.push({ value, label });
  }
  if (hasUnassigned) {
    options.push({ value: FILTER_UNASSIGNED_VALUE, label: unassignedLabel });
  }
  return options;
}

/** Matches an entry text field against a selected filter option key. */
export function matchesTextFilter(
  entryValue: string | null | undefined,
  selectedFilter: string,
): boolean {
  if (!selectedFilter) {
    return true;
  }
  const normalizedKey =
    entryValue?.trim().toUpperCase() || FILTER_UNASSIGNED_VALUE;
  return normalizedKey === selectedFilter;
}
