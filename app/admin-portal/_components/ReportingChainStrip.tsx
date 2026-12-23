'use client';

import {
  getInitials,
  type AdminEmployee,
  type ReportingLookupStatus,
} from './types';

type ReportingChainStripProps = {
  selectedEmployee: AdminEmployee;
  editingEmployeeCode: string | null;
  selectedFunctionName: string;
  reportingEmployeeCode: string;
  reportingEmployeeName: string;
  reportingLookupStatus: ReportingLookupStatus;
  totalAssignments: number;
  activeFunctionsCount: number;
  distinctManagersCount: number;
};

export default function ReportingChainStrip({
  selectedEmployee,
  editingEmployeeCode,
  selectedFunctionName,
  reportingEmployeeCode,
  reportingEmployeeName,
  reportingLookupStatus,
  totalAssignments,
  activeFunctionsCount,
  distinctManagersCount,
}: ReportingChainStripProps) {
  const hasEmployee = Boolean(selectedEmployee.EmployeeCode);
  const trimmedManagerCode = reportingEmployeeCode.trim();
  const hasVerifiedManager =
    reportingLookupStatus === 'found' && Boolean(reportingEmployeeName);

  const statusMeta = editingEmployeeCode
    ? {
        label: `Editing #${editingEmployeeCode}`,
        dotClass: 'bg-amber-400',
        badgeClass: 'border-amber-300/40 bg-amber-400/15 text-amber-100',
      }
    : hasEmployee && hasVerifiedManager && selectedFunctionName
      ? {
          label: 'Ready to Save',
          dotClass: 'bg-emerald-400',
          badgeClass: 'border-emerald-300/35 bg-emerald-400/15 text-emerald-100',
        }
      : hasEmployee
        ? {
            label: 'Assign Manager',
            dotClass: 'bg-amber-300',
            badgeClass: 'border-white/20 bg-white/10 text-emerald-50',
          }
        : {
            label: 'Standby',
            dotClass: 'bg-emerald-300/70',
            badgeClass: 'border-white/15 bg-white/10 text-emerald-100/90',
          };

  return (
    <section
      aria-label="Live reporting hierarchy preview"
      className="master-calibration-panel relative flex flex-col justify-between overflow-hidden rounded-2xl border border-[#184b41] p-5 text-white shadow-sm sm:p-6"
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="master-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-300/95">
              Chain of Command
            </span>
            <span className="text-white/25" aria-hidden="true">
              /
            </span>
            <span className="master-mono text-[11px] text-emerald-100/75">
              Live Link
            </span>
          </div>
          <span
            className={`master-mono inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${statusMeta.badgeClass}`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
              aria-hidden="true"
            />
            {statusMeta.label}
          </span>
        </div>

        {/* Reporting Chain Blueprint Diagram */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center">
          {/* Employee Node */}
          <div
            className={`rounded-xl border p-3.5 transition-colors duration-200 ${
              hasEmployee
                ? 'border-white/25 bg-white/10 backdrop-blur-[2px]'
                : 'border-dashed border-white/20 bg-black/15'
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`master-mono flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                  hasEmployee
                    ? 'bg-white text-[#09201c]'
                    : 'border border-white/20 bg-white/5 text-white/50'
                }`}
                aria-hidden="true"
              >
                {hasEmployee
                  ? getInitials(
                      selectedEmployee.EmployeeName,
                      selectedEmployee.EmployeeCode,
                    )
                  : '01'}
              </div>
              <div className="min-w-0 flex-1">
                <p className="master-mono truncate text-[10px] uppercase tracking-[0.14em] text-emerald-200/75">
                  {hasEmployee ? selectedEmployee.EmployeeCode : 'Employee'}
                </p>
                <p className="mt-0.5 truncate text-sm font-semibold text-white">
                  {hasEmployee
                    ? selectedEmployee.EmployeeName ||
                      selectedEmployee.EmployeeCode
                    : 'Load employee code'}
                </p>
                <p className="truncate text-[11px] text-emerald-100/70">
                  {hasEmployee
                    ? selectedEmployee.Department ||
                      selectedEmployee.Designation ||
                      'Darwin HRIS'
                    : 'Source: Darwin Master'}
                </p>
              </div>
            </div>
          </div>

          {/* Connector + Function Node */}
          <div className="flex items-center justify-center gap-2 sm:flex-col sm:gap-1.5">
            <span
              className={`master-mono inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider ${
                selectedFunctionName
                  ? 'border-amber-300/45 bg-amber-400/15 text-amber-200'
                  : 'border-white/15 bg-white/5 text-emerald-100/65'
              }`}
              title={selectedFunctionName || 'Function not selected'}
            >
              <span className="truncate max-w-[120px]">
                {selectedFunctionName || 'Function'}
              </span>
            </span>
            <div
              className="flex items-center gap-1 text-emerald-200/70"
              aria-hidden="true"
            >
              <span className="hidden h-px w-6 bg-emerald-200/35 sm:block" />
              <svg
                className="h-3.5 w-3.5 rotate-90 sm:rotate-0"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M14 5l7 7m0 0l-7 7m7-7H3"
                />
              </svg>
            </div>
          </div>

          {/* Reporting Officer Node */}
          <div
            className={`rounded-xl border p-3.5 transition-colors duration-200 ${
              hasVerifiedManager
                ? 'border-emerald-300/40 bg-emerald-500/12 backdrop-blur-[2px]'
                : reportingLookupStatus === 'not-found'
                  ? 'border-amber-300/45 bg-amber-500/12'
                  : 'border-dashed border-white/20 bg-black/15'
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`master-mono flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                  hasVerifiedManager
                    ? 'bg-emerald-400 text-[#09201c]'
                    : reportingLookupStatus === 'not-found'
                      ? 'bg-amber-300 text-[#09201c]'
                      : 'border border-white/20 bg-white/5 text-white/50'
                }`}
                aria-hidden="true"
              >
                {hasVerifiedManager
                  ? getInitials(reportingEmployeeName, trimmedManagerCode)
                  : reportingLookupStatus === 'loading'
                    ? '..'
                    : '02'}
              </div>
              <div className="min-w-0 flex-1">
                <p className="master-mono truncate text-[10px] uppercase tracking-[0.14em] text-emerald-200/75">
                  {trimmedManagerCode || 'Reporting Officer'}
                </p>
                <p className="mt-0.5 truncate text-sm font-semibold text-white">
                  {hasVerifiedManager
                    ? reportingEmployeeName
                    : reportingLookupStatus === 'loading'
                      ? 'Verifying manager...'
                      : reportingLookupStatus === 'not-found'
                        ? 'Not found in Darwin'
                        : 'Select manager code'}
                </p>
                <p className="truncate text-[11px] text-emerald-100/70">
                  {hasVerifiedManager
                    ? 'Verified approver'
                    : 'Receives approval queue'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Compact Telemetry Strip */}
      <dl className="mt-5 grid grid-cols-3 divide-x divide-white/12 rounded-xl border border-white/12 bg-black/20">
        <div className="px-3.5 py-2.5">
          <dt className="master-mono text-[10px] uppercase tracking-wider text-emerald-100/65">
            Assigned
          </dt>
          <dd className="master-mono mt-0.5 text-base font-bold tabular-nums text-white sm:text-lg">
            {totalAssignments}
          </dd>
        </div>
        <div className="px-3.5 py-2.5">
          <dt className="master-mono text-[10px] uppercase tracking-wider text-emerald-100/65">
            Managers
          </dt>
          <dd className="master-mono mt-0.5 text-base font-bold tabular-nums text-white sm:text-lg">
            {distinctManagersCount}
          </dd>
        </div>
        <div className="px-3.5 py-2.5">
          <dt className="master-mono text-[10px] uppercase tracking-wider text-emerald-100/65">
            Functions
          </dt>
          <dd className="master-mono mt-0.5 text-base font-bold tabular-nums text-amber-300 sm:text-lg">
            {activeFunctionsCount}
          </dd>
        </div>
      </dl>
    </section>
  );
}
