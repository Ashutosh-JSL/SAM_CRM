'use client';

import type { RefObject } from 'react';
import CustomSelect from '@/app/components/CustomSelect';
import FieldError from '@/app/components/FieldError';
import { type FieldErrors } from '@/app/lib/formValidation';
import {
  type AdminEmployee,
  type AssignmentField,
  type FunctionOption,
  type ReportingLookupStatus,
  type SearchField,
} from './types';

type AssignmentWorkbenchProps = {
  formCardRef: RefObject<HTMLElement | null>;
  editingEmployeeCode: string | null;
  employeeCode: string;
  selectedEmployee: AdminEmployee;
  functions: FunctionOption[];
  functionId: string;
  reportingEmployeeCode: string;
  reportingEmployeeName: string;
  reportingLookupStatus: ReportingLookupStatus;
  searchErrors: FieldErrors<SearchField>;
  formErrors: FieldErrors<AssignmentField>;
  isLoading: boolean;
  isSearching: boolean;
  isFetchingReporting: boolean;
  isSaving: boolean;
  onEmployeeCodeChange: (value: string) => void;
  onEmployeeCodeBlur: () => void;
  onSearchSubmit: (event: React.FormEvent) => void;
  onFunctionChange: (value: string) => void;
  onFunctionBlur: () => void;
  onReportingCodeChange: (value: string) => void;
  onReportingCodeBlur: () => void;
  onFetchReportingOfficer: () => void;
  onAssignmentSubmit: (event: React.FormEvent) => void;
  onReset: () => void;
};

export default function AssignmentWorkbench({
  formCardRef,
  editingEmployeeCode,
  employeeCode,
  selectedEmployee,
  functions,
  functionId,
  reportingEmployeeCode,
  reportingEmployeeName,
  reportingLookupStatus,
  searchErrors,
  formErrors,
  isLoading,
  isSearching,
  isFetchingReporting,
  isSaving,
  onEmployeeCodeChange,
  onEmployeeCodeBlur,
  onSearchSubmit,
  onFunctionChange,
  onFunctionBlur,
  onReportingCodeChange,
  onReportingCodeBlur,
  onFetchReportingOfficer,
  onAssignmentSubmit,
  onReset,
}: AssignmentWorkbenchProps) {
  const hasEmployee = Boolean(selectedEmployee.EmployeeCode);
  const isSelfReporting =
    Boolean(selectedEmployee.EmployeeCode.trim()) &&
    reportingEmployeeCode.trim().toUpperCase() ===
      selectedEmployee.EmployeeCode.trim().toUpperCase();
  const canClear = Boolean(
    editingEmployeeCode ||
      employeeCode.trim() ||
      hasEmployee ||
      reportingEmployeeCode.trim(),
  );

  return (
    <section
      ref={formCardRef}
      aria-label="Reporting officer assignment form"
      className="rounded-xl border border-[#dce2ea] bg-gradient-to-b from-white to-[#fafcfe] shadow-xs xl:sticky xl:top-6 xl:self-start"
    >
      <div className="flex items-center justify-between gap-3 border-b border-[#dce2ea] bg-gradient-to-b from-white to-[#f6f8fc] px-5 py-3.5 rounded-t-xl">
        <h3 className="text-sm font-semibold text-slate-900">
          {editingEmployeeCode
            ? 'Edit Reporting Assignment'
            : 'Assign Reporting Officer'}
        </h3>
        {canClear ? (
          <button
            type="button"
            onClick={onReset}
            className="h-8 cursor-pointer rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
          >
            {editingEmployeeCode ? 'Cancel' : 'Clear'}
          </button>
        ) : null}
      </div>

      <div className="space-y-4 p-5">
        {editingEmployeeCode ? (
          <p className="rounded-lg border border-[#1e3a5f]/20 bg-[#1e3a5f]/5 px-3 py-2 text-xs text-[#1e3a5f]">
            Editing employee{' '}
            <span className="font-mono font-semibold">
              {editingEmployeeCode}
            </span>
            . Update the function or reporting officer below.
          </p>
        ) : null}

        <form noValidate onSubmit={onSearchSubmit}>
          <label
            htmlFor="admin-employee-code"
            className="mb-1.5 block text-xs font-medium text-slate-700"
          >
            Employee Code *
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="admin-employee-code"
              type="text"
              required
              maxLength={20}
              readOnly={Boolean(editingEmployeeCode)}
              value={employeeCode}
              aria-invalid={Boolean(searchErrors.employeeCode)}
              aria-describedby={
                searchErrors.employeeCode
                  ? 'admin-employee-code-error'
                  : undefined
              }
              onChange={(event) => {
                if (editingEmployeeCode) {
                  return;
                }
                onEmployeeCodeChange(event.target.value);
              }}
              onBlur={() => {
                if (!editingEmployeeCode) {
                  onEmployeeCodeBlur();
                }
              }}
              className={`h-11 min-w-0 flex-1 rounded-lg border px-3 font-mono text-base outline-none transition-colors sm:h-9 sm:text-sm ${
                editingEmployeeCode
                  ? 'border-slate-200 bg-slate-50 text-slate-600'
                  : searchErrors.employeeCode
                    ? 'border-red-300 bg-white text-slate-900 focus:border-red-500 focus:ring-2 focus:ring-red-100'
                    : 'border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-[#1e3a5f] focus:ring-2 focus:ring-[#1e3a5f]/15'
              }`}
              placeholder="90012026"
            />
            {!editingEmployeeCode ? (
              <button
                type="submit"
                disabled={isSearching || !employeeCode.trim()}
                aria-busy={isSearching}
                className="h-11 shrink-0 cursor-pointer rounded-lg bg-gradient-to-b from-[#254773] to-[#193252] px-4 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all hover:from-[#1f3d63] hover:to-[#13263f] disabled:cursor-not-allowed disabled:from-transparent disabled:to-transparent disabled:bg-slate-300 disabled:text-slate-600 disabled:shadow-none sm:h-9"
              >
                {isSearching ? 'Loading...' : 'Load'}
              </button>
            ) : null}
          </div>
          <FieldError
            id="admin-employee-code-error"
            message={searchErrors.employeeCode}
          />
        </form>

        {/* Compact Employee Summary */}
        {hasEmployee ? (
          <dl className="grid grid-cols-1 gap-x-4 gap-y-2 rounded-lg border border-slate-200 bg-[#f4f6f9]/80 px-3.5 py-3 text-xs sm:grid-cols-2">
            <div className="sm:col-span-2">
              <dt className="text-[11px] text-slate-500">Employee Name</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {selectedEmployee.EmployeeName || selectedEmployee.EmployeeCode}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[11px] text-slate-500">Designation</dt>
              <dd className="mt-0.5 truncate text-slate-700">
                {selectedEmployee.Designation || '-'}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[11px] text-slate-500">Department</dt>
              <dd className="mt-0.5 truncate text-slate-700">
                {selectedEmployee.Department || '-'}
              </dd>
            </div>
          </dl>
        ) : null}

        <form
          noValidate
          onSubmit={onAssignmentSubmit}
          className="space-y-4 border-t border-slate-100 pt-4"
        >
          <div>
            <label
              htmlFor="admin-function-id"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Function *
            </label>
            <CustomSelect
              id="admin-function-id"
              disabled={isLoading || functions.length === 0}
              value={functionId}
              placeholder="Select function"
              hasError={Boolean(formErrors.functionId)}
              ariaInvalid={Boolean(formErrors.functionId)}
              ariaDescribedBy={
                formErrors.functionId ? 'admin-function-id-error' : undefined
              }
              options={functions.map((item) => ({
                value: String(item.FunctionID),
                label: String(item.FunctionName ?? item.FunctionID),
              }))}
              onChange={onFunctionChange}
              onBlur={onFunctionBlur}
            />
            <FieldError
              id="admin-function-id-error"
              message={formErrors.functionId}
            />
          </div>

          <div>
            <label
              htmlFor="admin-reporting-code"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Reporting Officer Code *
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="admin-reporting-code"
                type="text"
                required
                maxLength={20}
                value={reportingEmployeeCode}
                aria-invalid={Boolean(formErrors.reportingEmployeeCode)}
                aria-describedby={
                  formErrors.reportingEmployeeCode
                    ? 'admin-reporting-code-error'
                    : 'admin-reporting-lookup-hint'
                }
                onChange={(event) => onReportingCodeChange(event.target.value)}
                onBlur={onReportingCodeBlur}
                className={`h-11 min-w-0 flex-1 rounded-lg border bg-white px-3 font-mono text-base text-slate-900 outline-none transition-colors placeholder:text-slate-400 sm:h-9 sm:text-sm ${
                  formErrors.reportingEmployeeCode
                    ? 'border-red-300 focus:border-red-500 focus:ring-2 focus:ring-red-100'
                    : 'border-slate-200 focus:border-[#1e3a5f] focus:ring-2 focus:ring-[#1e3a5f]/15'
                }`}
                placeholder="Enter reporting code"
              />
              <button
                type="button"
                onClick={onFetchReportingOfficer}
                disabled={
                  isFetchingReporting ||
                  !reportingEmployeeCode.trim() ||
                  isSelfReporting
                }
                aria-busy={isFetchingReporting}
                className="h-11 shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 sm:h-9"
              >
                {isFetchingReporting ? 'Fetching...' : 'Fetch'}
              </button>
            </div>
            <FieldError
              id="admin-reporting-code-error"
              message={formErrors.reportingEmployeeCode}
            />
            {!formErrors.reportingEmployeeCode ? (
              <p
                id="admin-reporting-lookup-hint"
                className={`mt-1.5 text-xs ${
                  reportingLookupStatus === 'found'
                    ? 'text-emerald-700'
                    : reportingLookupStatus === 'not-found'
                      ? 'text-amber-700'
                      : 'text-slate-500'
                }`}
              >
                {reportingLookupStatus === 'loading'
                  ? 'Looking up manager in Darwin...'
                  : reportingLookupStatus === 'found'
                    ? `Verified: ${reportingEmployeeName}`
                    : reportingLookupStatus === 'not-found'
                      ? 'No matching Darwin employee found.'
                      : 'Enter reporting code to verify manager name.'}
              </p>
            ) : null}
          </div>

          <div className="pt-1">
            <button
              type="submit"
              disabled={isSaving}
              aria-busy={isSaving}
              className="h-11 w-full cursor-pointer rounded-lg bg-gradient-to-b from-[#254773] to-[#193252] px-4 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all hover:from-[#1f3d63] hover:to-[#13263f] disabled:cursor-not-allowed disabled:from-transparent disabled:to-transparent disabled:bg-slate-300 disabled:text-slate-600 disabled:shadow-none sm:h-9"
            >
              {isSaving
                ? 'Saving...'
                : editingEmployeeCode
                  ? 'Update Assignment'
                  : 'Save Assignment'}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
