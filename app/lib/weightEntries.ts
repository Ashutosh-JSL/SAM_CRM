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

export function createEmptyWeightEntryForm(): WeightEntryForm {
  return {
    entryDate: getLocalTodayDate(),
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

export function isReportingApprovalLocked(status: string | null | undefined) {
  return status === 'Pending' || status === 'Approved' || status === 'Rejected';
}
