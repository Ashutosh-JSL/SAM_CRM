'use client';

import { useId, type ChangeEvent, type FormEvent } from 'react';
import FieldError from '@/app/components/FieldError';
import type { UserSession } from '@/app/components/AppShell';
import type { FieldErrors } from '@/app/lib/formValidation';
import {
  formatDecimal,
  formatEmployee,
  getWeightDifferenceInputClass,
  isHighVarianceWeight,
  type Employee,
  type Shift,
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
      : 'border-slate-200 focus:border-[#113831] focus:ring-2 focus:ring-[#113831]/15'
  } ${extra}`;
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
      <div className="mb-6 flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
              Weight Entry Workspace
            </h2>
            {selectedShift ? (
              <span className="rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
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

        <div className="grid w-full grid-cols-3 divide-x divide-slate-200 rounded-xl border border-slate-200 bg-white shadow-xs sm:w-auto">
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
            <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[#c27803] sm:text-lg">
              {pendingReportingApprovalCount}
            </p>
          </div>
          <div className="px-3.5 py-2.5 sm:px-5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Employees
            </p>
            <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[#113831] sm:text-lg">
              {employees.length}
            </p>
          </div>
        </div>
      </div>

      <form
        noValidate
        onSubmit={onSubmit}
        className="w-full rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
      >
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <h3 className="text-sm font-semibold text-slate-900">
            New Weight Record
          </h3>
          <span className="text-xs text-slate-500">
            Fields marked * are required
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor={`${baseId}-entryDate`}
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Entry Date *
            </label>
            <input
              id={`${baseId}-entryDate`}
              type="date"
              required
              aria-invalid={Boolean(fieldErrors.entryDate)}
              aria-describedby={
                fieldErrors.entryDate
                  ? `${baseId}-entryDate-error`
                  : undefined
              }
              value={form.entryDate}
              onChange={onFieldChange('entryDate')}
              onBlur={() => onFieldBlur('entryDate')}
              className={getControlClass(
                Boolean(fieldErrors.entryDate),
                'font-mono',
              )}
            />
            <FieldError
              id={`${baseId}-entryDate-error`}
              message={fieldErrors.entryDate}
            />
          </div>

          <div>
            <label
              htmlFor={`${baseId}-shiftId`}
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Shift *
            </label>
            <select
              id={`${baseId}-shiftId`}
              required
              disabled={isLoading}
              aria-invalid={Boolean(fieldErrors.shiftId)}
              aria-describedby={
                fieldErrors.shiftId ? `${baseId}-shiftId-error` : undefined
              }
              value={form.shiftId}
              onChange={onFieldChange('shiftId')}
              onBlur={() => onFieldBlur('shiftId')}
              className={getControlClass(
                Boolean(fieldErrors.shiftId),
                'disabled:bg-slate-50 disabled:text-slate-500',
              )}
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
            <FieldError
              id={`${baseId}-shiftId-error`}
              message={fieldErrors.shiftId}
            />
          </div>

          <div>
            <label
              htmlFor={`${baseId}-workCenterId`}
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Work Center *
            </label>
            <select
              id={`${baseId}-workCenterId`}
              required
              disabled={isLoading}
              aria-invalid={Boolean(fieldErrors.workCenterId)}
              aria-describedby={
                fieldErrors.workCenterId
                  ? `${baseId}-workCenterId-error`
                  : undefined
              }
              value={form.workCenterId}
              onChange={onFieldChange('workCenterId')}
              onBlur={() => onFieldBlur('workCenterId')}
              className={getControlClass(
                Boolean(fieldErrors.workCenterId),
                'disabled:bg-slate-50 disabled:text-slate-500',
              )}
            >
              <option value="">
                {isLoading ? 'Loading work centers...' : 'Select work center'}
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
            <FieldError
              id={`${baseId}-workCenterId-error`}
              message={fieldErrors.workCenterId}
            />
          </div>

          <div>
            <label
              htmlFor={`${baseId}-department`}
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Department
            </label>
            <input
              id={`${baseId}-department`}
              type="text"
              readOnly
              value={user.department || 'Not available'}
              className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50/80 px-3 text-base text-slate-600 outline-none sm:h-10 sm:text-sm"
            />
          </div>

          <div>
            <label
              htmlFor={`${baseId}-reportingName`}
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Reporting Name
            </label>
            <input
              id={`${baseId}-reportingName`}
              type="text"
              readOnly
              value={user.reportingName || 'Not available'}
              className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50/80 px-3 text-base text-slate-600 outline-none sm:h-10 sm:text-sm"
            />
          </div>

          <div>
            <label
              htmlFor={`${baseId}-standardWeight`}
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Standard Weight *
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
                'font-mono tabular-nums',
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
              Observed Weight *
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
                'font-mono tabular-nums',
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
              Weight Difference (Standard - Observed)
            </label>
            <input
              id={`${baseId}-weightDifference`}
              type="text"
              readOnly
              placeholder="-"
              value={weightDifference}
              className={`h-11 w-full rounded-lg border px-3 font-mono text-base font-semibold tabular-nums outline-none transition-colors duration-150 sm:h-10 sm:text-sm ${getWeightDifferenceInputClass(
                weightDifference,
                toleranceKg,
              )}`}
            />
            {hasHighVariance ? (
              <p
                role="status"
                aria-live="polite"
                className="mt-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800"
              >
                Note: Weight difference exceeds ±{formatDecimal(toleranceKg)} kg.
                Instrumentation team will be intimated.
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor={`${baseId}-operationSignBy`}
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Operation Sign By
            </label>
            <input
              id={`${baseId}-operationSignBy`}
              type="text"
              readOnly
              value={operationSignByLabel}
              className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50/80 px-3 text-base text-slate-600 outline-none sm:h-10 sm:text-sm"
            />
          </div>

          <div>
            <label
              htmlFor={`${baseId}-qualitySignBy`}
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Quality Sign By *
            </label>
            <select
              id={`${baseId}-qualitySignBy`}
              required
              disabled={isLoading || qualityEmployees.length === 0}
              aria-invalid={Boolean(fieldErrors.qualitySignBy)}
              aria-describedby={
                fieldErrors.qualitySignBy
                  ? `${baseId}-qualitySignBy-error`
                  : undefined
              }
              value={form.qualitySignBy}
              onChange={onFieldChange('qualitySignBy')}
              onBlur={() => onFieldBlur('qualitySignBy')}
              className={getControlClass(
                Boolean(fieldErrors.qualitySignBy),
                'disabled:bg-slate-50 disabled:text-slate-500',
              )}
            >
              <option value="">
                {isLoading
                  ? 'Loading quality signers...'
                  : qualityEmployees.length === 0
                    ? 'No Quality role users found'
                    : 'Select quality signer'}
              </option>
              {qualityEmployees.map((employee) => (
                <option key={employee.EmployeeID} value={employee.EmployeeID}>
                  {formatEmployee(employee.EmployeeID, employee.EmployeeName)}
                </option>
              ))}
            </select>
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

        <div className="mt-5 flex justify-end border-t border-slate-100 pt-4">
          <button
            type="submit"
            disabled={isSavingEntry || isLoading}
            aria-busy={isSavingEntry}
            className="h-11 w-full cursor-pointer rounded-lg bg-[#113831] px-5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#0c2924] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 sm:h-10 sm:w-auto sm:text-xs"
          >
            {isSavingEntry ? 'Saving...' : 'Save Weight Entry'}
          </button>
        </div>
      </form>
    </>
  );
}
