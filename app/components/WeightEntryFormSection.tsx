'use client';

import { useId, type ChangeEvent, type FormEvent } from 'react';
import CustomSelect from '@/app/components/CustomSelect';
import FieldError from '@/app/components/FieldError';
import type { UserSession } from '@/app/components/AppShell';
import type { FieldErrors } from '@/app/lib/formValidation';
import {
  formatDecimal,
  formatEmployee,
  getWeightDifferenceInputClass,
  isHighVarianceWeight,
  splitEntryDateTime,
  type Employee,
  type Shift,
  type ShiftCode,
  type WeightEntryForm,
  type WorkCenter,
} from '@/app/lib/weightEntries';

export type WeightEntryFieldName = keyof WeightEntryForm;

type WeightEntryFormSectionProps = {
  user: UserSession;
  form: WeightEntryForm;
  fieldErrors: FieldErrors<WeightEntryFieldName>;
  shifts: Shift[];
  workCenters: WorkCenter[];
  employees: Employee[];
  qualityEmployees: Employee[];
  entriesCount: number;
  pendingReportingApprovalCount: number;
  selectedShift?: Shift;
  autoShiftCode: ShiftCode;
  autoShiftRangeLabel: string;
  isShiftAutoSelected: boolean;
  selectedWorkCenter?: WorkCenter;
  weightDifference: string;
  toleranceKg: number;
  isLoading: boolean;
  isSavingEntry: boolean;
  onFieldChange: (
    field: WeightEntryFieldName,
  ) => (
    event: ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >,
  ) => void;
  onFieldBlur: (field: WeightEntryFieldName) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

function getControlClass(hasError: boolean, extra = '') {
  return `h-11 sm:h-10 w-full rounded-lg border bg-white px-3 text-base sm:text-sm text-slate-900 outline-none transition-colors duration-150 ${
    hasError
      ? 'border-red-400 focus:border-red-500 focus:ring-2 focus:ring-red-100'
      : 'border-slate-200 focus:border-[#1e3a5f] focus:ring-2 focus:ring-[#1e3a5f]/15'
  } ${extra}`;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function formatDisplayDate(isoDate: string): { weekday: string; label: string } {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return { weekday: '', label: isoDate || '-' };
  }
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const parsed = new Date(year, monthIdx, day);
  if (Number.isNaN(parsed.getTime()) || !MONTHS[monthIdx]) {
    return { weekday: '', label: isoDate };
  }
  return {
    weekday: WEEKDAYS[parsed.getDay()],
    label: `${String(day).padStart(2, '0')} ${MONTHS[monthIdx]} ${year}`,
  };
}

export default function WeightEntryFormSection({
  user,
  form,
  fieldErrors,
  shifts,
  workCenters,
  employees,
  qualityEmployees,
  entriesCount,
  pendingReportingApprovalCount,
  selectedShift,
  autoShiftCode,
  autoShiftRangeLabel,
  isShiftAutoSelected,
  selectedWorkCenter,
  weightDifference,
  toleranceKg,
  isLoading,
  isSavingEntry,
  onFieldChange,
  onFieldBlur,
  onSubmit,
}: WeightEntryFormSectionProps) {
  const baseId = useId();
  const entryDateTimeParts = splitEntryDateTime(form.entryDate);
  const displayDate = formatDisplayDate(entryDateTimeParts.date);
  const handleSelectChange =
    (field: WeightEntryFieldName) => (value: string) => {
      onFieldChange(field)({
        target: { value },
      } as ChangeEvent<HTMLSelectElement>);
    };
  const hasHighVariance = isHighVarianceWeight(weightDifference, toleranceKg);
  const currentEmployeeCode = user.employeeCode || user.userId || '';
  const operationDisplayName = user.name || user.username || '';
  const operationSignByLabel =
    currentEmployeeCode &&
    operationDisplayName &&
    operationDisplayName !== currentEmployeeCode
      ? formatEmployee(currentEmployeeCode, operationDisplayName)
      : operationDisplayName || currentEmployeeCode || 'Not available';

  return (
    <>
      <div className="mb-6 flex flex-col gap-4 border-b border-[#dce2ea] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
              Weight Entry Workspace
            </h2>
            {selectedShift ? (
              <span className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-[#1e3a5f] ring-1 ring-inset ring-blue-200">
                Shift {selectedShift.ShiftName}
              </span>
            ) : null}
            {selectedWorkCenter ? (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-inset ring-slate-200">
                {selectedWorkCenter.WorkCenterName}
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Capture observed weight, review variance, and route entries for
            reporting approval.
          </p>
        </div>

        <div className="grid w-full grid-cols-3 divide-x divide-[#dce2ea] rounded-xl border border-[#dce2ea] bg-gradient-to-b from-white to-[#f6f8fc] shadow-xs sm:w-auto">
          <div className="px-3.5 py-2.5 sm:px-5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Entries
            </p>
            <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-slate-900 sm:text-lg">
              {entriesCount}
            </p>
          </div>
          <div className="px-3.5 py-2.5 sm:px-5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Pending
            </p>
            <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-amber-700 sm:text-lg">
              {pendingReportingApprovalCount}
            </p>
          </div>
          <div className="px-3.5 py-2.5 sm:px-5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Employees
            </p>
            <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[#1e3a5f] sm:text-lg">
              {employees.length}
            </p>
          </div>
        </div>
      </div>

      <form
        noValidate
        onSubmit={onSubmit}
        className="w-full overflow-hidden rounded-xl border border-[#dce2ea] bg-gradient-to-b from-white to-[#fafcfe] shadow-xs"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dce2ea] bg-gradient-to-b from-white to-[#f8fafc] px-4 py-3.5 sm:px-6">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              New Weight Record
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Fields marked * are required
            </p>
          </div>
          <div
            role="status"
            aria-label={`Live entry timestamp: ${displayDate.weekday} ${displayDate.label}, ${entryDateTimeParts.time}.`}
            title="Live timestamp (read-only) · Refreshes every 5 seconds"
            className="inline-flex max-w-full flex-wrap items-center divide-x divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-[#f0f3f7]/80 sm:flex-nowrap"
          >
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-slate-700">
              <svg
                className="h-3.5 w-3.5 shrink-0 text-slate-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.8}
                  d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                />
              </svg>
              {displayDate.weekday ? (
                <span className="text-slate-500">{displayDate.weekday},</span>
              ) : null}
              <span className="whitespace-nowrap font-medium text-slate-900">
                {displayDate.label}
              </span>
            </div>

            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-xs tabular-nums text-slate-900">
              <svg
                className="h-3.5 w-3.5 shrink-0 text-slate-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.8}
                  d="M12 8v4l3 2m6-2a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              <span className="whitespace-nowrap font-semibold tracking-tight">
                {entryDateTimeParts.time}
              </span>
            </div>

            <div className="inline-flex items-center gap-1.5 bg-emerald-50/70 px-2.5 py-1.5">
              <span className="relative flex h-2 w-2" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              {/* <span className="whitespace-nowrap text-[10px] font-semibold uppercase tracking-wider text-emerald-800">
                Live
              </span> */}
            </div>
          </div>
        </div>

        {/* Auto-filled Read-Only Context Strip */}
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 border-b border-[#dce2ea] bg-gradient-to-b from-[#f6f8fc] to-[#eef2f7] px-4 py-3 text-xs sm:px-6 lg:grid-cols-4">
          <div className="min-w-0">
            <dt className="text-[11px] font-medium text-slate-500">
              Shift (Auto)
            </dt>
            <dd className="mt-0.5 truncate font-semibold text-slate-900">
              {selectedShift?.ShiftName
                ? `Shift ${selectedShift.ShiftName}`
                : `Shift ${autoShiftCode}`}
              <span className="ml-1.5 font-normal text-slate-500">
                {autoShiftRangeLabel}
              </span>
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[11px] font-medium text-slate-500">
              Department
            </dt>
            <dd className="mt-0.5 truncate font-medium text-slate-800">
              {user.department || 'Not available'}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[11px] font-medium text-slate-500">
              Operation Sign By
            </dt>
            <dd className="mt-0.5 truncate font-medium text-slate-800">
              {operationSignByLabel}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[11px] font-medium text-slate-500">
              Reporting Officer
            </dt>
            <dd className="mt-0.5 truncate font-medium text-slate-800">
              {user.reportingName || 'Not available'}
            </dd>
          </div>
        </dl>

        {/* Editable Entry Fields */}
        <div className="space-y-5 p-4 sm:p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {!isShiftAutoSelected ? (
              <div>
                <label
                  htmlFor={`${baseId}-shiftId`}
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Shift *
                </label>
                <CustomSelect
                  id={`${baseId}-shiftId`}
                  size="md"
                  disabled={isLoading}
                  placeholder={isLoading ? 'Loading shifts...' : 'Select shift'}
                  hasError={Boolean(fieldErrors.shiftId)}
                  ariaInvalid={Boolean(fieldErrors.shiftId)}
                  ariaDescribedBy={
                    fieldErrors.shiftId ? `${baseId}-shiftId-error` : undefined
                  }
                  value={form.shiftId}
                  options={shifts.map((shift) => ({
                    value: String(shift.ShiftID),
                    label: shift.ShiftName ?? String(shift.ShiftID),
                  }))}
                  onChange={handleSelectChange('shiftId')}
                  onBlur={() => onFieldBlur('shiftId')}
                />
                <FieldError
                  id={`${baseId}-shiftId-error`}
                  message={fieldErrors.shiftId}
                />
              </div>
            ) : null}

            <div>
              <label
                htmlFor={`${baseId}-workCenterId`}
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Work Center *
              </label>
              <CustomSelect
                id={`${baseId}-workCenterId`}
                size="md"
                disabled={isLoading}
                placeholder={
                  isLoading ? 'Loading work centers...' : 'Select work center'
                }
                hasError={Boolean(fieldErrors.workCenterId)}
                ariaInvalid={Boolean(fieldErrors.workCenterId)}
                ariaDescribedBy={
                  fieldErrors.workCenterId
                    ? `${baseId}-workCenterId-error`
                    : undefined
                }
                value={form.workCenterId}
                options={workCenters.map((workCenter) => ({
                  value: String(workCenter.WorkCenterID),
                  label:
                    workCenter.WorkCenterName ??
                    String(workCenter.WorkCenterID),
                }))}
                onChange={handleSelectChange('workCenterId')}
                onBlur={() => onFieldBlur('workCenterId')}
              />
              <FieldError
                id={`${baseId}-workCenterId-error`}
                message={fieldErrors.workCenterId}
              />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-standardWeight`}
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Standard Weight (kg) *
              </label>
              <input
                id={`${baseId}-standardWeight`}
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                required
                placeholder="0.00"
                aria-invalid={Boolean(fieldErrors.standardWeight)}
                aria-describedby={
                  fieldErrors.standardWeight
                    ? `${baseId}-standardWeight-error`
                    : undefined
                }
                value={form.standardWeight}
                onChange={onFieldChange('standardWeight')}
                onBlur={() => onFieldBlur('standardWeight')}
                className={getControlClass(
                  Boolean(fieldErrors.standardWeight),
                  'font-mono tabular-nums placeholder:text-slate-400',
                )}
              />
              <FieldError
                id={`${baseId}-standardWeight-error`}
                message={fieldErrors.standardWeight}
              />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-actualWeight`}
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Observed Weight (kg) *
              </label>
              <input
                id={`${baseId}-actualWeight`}
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                required
                placeholder="0.00"
                aria-invalid={Boolean(fieldErrors.actualWeight)}
                aria-describedby={
                  fieldErrors.actualWeight
                    ? `${baseId}-actualWeight-error`
                    : undefined
                }
                value={form.actualWeight}
                onChange={onFieldChange('actualWeight')}
                onBlur={() => onFieldBlur('actualWeight')}
                className={getControlClass(
                  Boolean(fieldErrors.actualWeight),
                  'font-mono tabular-nums placeholder:text-slate-400',
                )}
              />
              <FieldError
                id={`${baseId}-actualWeight-error`}
                message={fieldErrors.actualWeight}
              />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-weightDifference`}
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Difference (Std &minus; Obs)
              </label>
              <input
                id={`${baseId}-weightDifference`}
                type="text"
                readOnly
                placeholder="0.00"
                value={weightDifference ? `${weightDifference} kg` : ''}
                className={`h-11 w-full rounded-lg border px-3 font-mono text-base font-semibold tabular-nums outline-none transition-colors duration-150 sm:h-10 sm:text-sm ${getWeightDifferenceInputClass(
                  weightDifference,
                  toleranceKg,
                )}`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor={`${baseId}-qualitySignBy`}
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Quality Sign By *
              </label>
              <CustomSelect
                id={`${baseId}-qualitySignBy`}
                size="md"
                disabled={isLoading || qualityEmployees.length === 0}
                placeholder={
                  isLoading
                    ? 'Loading quality signers...'
                    : qualityEmployees.length === 0
                      ? 'No Quality role users found'
                      : 'Select quality signer'
                }
                hasError={Boolean(fieldErrors.qualitySignBy)}
                ariaInvalid={Boolean(fieldErrors.qualitySignBy)}
                ariaDescribedBy={
                  fieldErrors.qualitySignBy
                    ? `${baseId}-qualitySignBy-error`
                    : undefined
                }
                value={form.qualitySignBy}
                options={qualityEmployees.map((employee) => ({
                  value: employee.EmployeeID,
                  label: formatEmployee(
                    employee.EmployeeID,
                    employee.EmployeeName,
                  ),
                }))}
                onChange={handleSelectChange('qualitySignBy')}
                onBlur={() => onFieldBlur('qualitySignBy')}
              />
              <FieldError
                id={`${baseId}-qualitySignBy-error`}
                message={fieldErrors.qualitySignBy}
              />
            </div>

            <div className="sm:col-span-2">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor={`${baseId}-remark`}
                  className="block text-xs font-medium text-slate-700"
                >
                  Remark
                </label>
                <span className="font-mono text-[11px] text-slate-500">
                  {form.remark.length}/255
                </span>
              </div>
              <input
                id={`${baseId}-remark`}
                type="text"
                maxLength={255}
                placeholder="Optional observation or variance note"
                aria-invalid={Boolean(fieldErrors.remark)}
                aria-describedby={
                  fieldErrors.remark ? `${baseId}-remark-error` : undefined
                }
                value={form.remark}
                onChange={onFieldChange('remark')}
                onBlur={() => onFieldBlur('remark')}
                className={getControlClass(
                  Boolean(fieldErrors.remark),
                  'placeholder:text-slate-400',
                )}
              />
              <FieldError
                id={`${baseId}-remark-error`}
                message={fieldErrors.remark}
              />
            </div>
          </div>

          <FieldError
            id={`${baseId}-entryDate-error`}
            message={fieldErrors.entryDate}
          />
          {isShiftAutoSelected ? (
            <FieldError
              id={`${baseId}-shiftId-error`}
              message={fieldErrors.shiftId}
            />
          ) : null}
        </div>

        {/* Footer with Tolerance Status + Primary Action */}
        <div className="flex flex-col gap-3 border-t border-slate-100 bg-gradient-to-b from-[#f8fafc] to-[#eef2f7] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="min-w-0">
            {hasHighVariance ? (
              <p
                role="status"
                aria-live="polite"
                className="text-xs font-medium text-amber-800"
              >
                Exceeds &plusmn;{formatDecimal(toleranceKg)} kg tolerance &mdash;
                reporting approval and instrumentation review required.
              </p>
            ) : weightDifference !== '' ? (
              <p
                role="status"
                aria-live="polite"
                className="text-xs font-medium text-emerald-700"
              >
                Within &plusmn;{formatDecimal(toleranceKg)} kg tolerance &mdash;
                reporting approval not required.
              </p>
            ) : (
              <p className="text-xs text-slate-500">
                Active tolerance limit:{' '}
                <span className="font-mono font-medium text-slate-700">
                  &plusmn;{formatDecimal(toleranceKg)} kg
                </span>
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSavingEntry || isLoading}
            aria-busy={isSavingEntry}
            className="h-11 w-full shrink-0 cursor-pointer rounded-lg bg-gradient-to-b from-[#254773] to-[#193252] px-5 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all duration-150 hover:from-[#1f3d63] hover:to-[#13263f] disabled:cursor-not-allowed disabled:from-transparent disabled:to-transparent disabled:bg-slate-300 disabled:text-slate-600 disabled:shadow-none sm:h-10 sm:w-auto sm:text-xs"
          >
            {isSavingEntry ? 'Saving...' : 'Save Weight Entry'}
          </button>
        </div>
      </form>
    </>
  );
}
