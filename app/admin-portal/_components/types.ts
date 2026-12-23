import { validateEmployeeCode } from '@/app/lib/formValidation';

export interface Notification {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export type AdminEmployee = {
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

export type FunctionOption = {
  FunctionID: number;
  FunctionName: string | null;
};

export type AdminPortalResponse = {
  success?: boolean;
  message?: string;
  employee?: AdminEmployee;
  lookupEmployee?: AdminEmployee;
  employees?: AdminEmployee[];
  functions?: FunctionOption[];
  emailSent?: boolean;
};

export type SearchField = 'employeeCode';
export type AssignmentField = 'functionId' | 'reportingEmployeeCode';
export type ReportingLookupStatus = 'idle' | 'loading' | 'found' | 'not-found';
export type AdminSortKey =
  | 'updated-desc'
  | 'code-asc'
  | 'name-asc'
  | 'function-asc';

export const emptyEmployee: AdminEmployee = {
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

export function validateReportingOfficerInput(
  value: string,
  targetEmployeeCode: string,
): string | undefined {
  const codeError = validateEmployeeCode(
    value,
    'Reporting employee code',
    20,
  );
  if (codeError) {
    return codeError;
  }
  if (
    targetEmployeeCode.trim() &&
    value.trim().toUpperCase() === targetEmployeeCode.trim().toUpperCase()
  ) {
    return 'Employee cannot be assigned as their own reporting officer.';
  }
  return undefined;
}

export function getInitials(
  name: string | null | undefined,
  fallbackCode?: string | null,
): string {
  const trimmed = name?.trim();
  if (trimmed) {
    const parts = trimmed.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return trimmed.slice(0, 2).toUpperCase();
  }
  const code = fallbackCode?.trim();
  return code ? code.slice(-2).toUpperCase() : '--';
}
