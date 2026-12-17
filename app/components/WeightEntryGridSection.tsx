'use client';

import {
  formatDecimal,
  formatEmployee,
  getApprovalStatusBadgeClass,
  getSavedEntryDifferenceBadgeClass,
  isEntryFlaggedForInstrumentation,
  isReportingApprovalLocked,
  type WeightEntryRecord,
} from '@/app/lib/weightEntries';

type WeightEntryGridSectionProps = {
  gridEntries: WeightEntryRecord[];
  isLoading: boolean;
  isSendingApproval: boolean;
  selectedEntryIdSet: Set<number>;
  selectedCount: number;
  isAllSelected: boolean;
  selectableCount: number;
  onToggleSelectAll: () => void;
  onToggleEntrySelection: (entry: WeightEntryRecord) => void;
  onSendForApproval: () => void;
};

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
}: {
  entry: WeightEntryRecord;
  reportingApprovalStatus: string;
}) {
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

  if (!instrumentationStatus) {
    return (
      <span className="text-xs text-slate-400">Not required</span>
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
  isLoading,
  isSendingApproval,
  selectedEntryIdSet,
  selectedCount,
  isAllSelected,
  selectableCount,
  onToggleSelectAll,
  onToggleEntrySelection,
  onSendForApproval,
}: WeightEntryGridSectionProps) {
  return (
    <section className="mt-6 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Weight Entries
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Latest 100 entries recorded by you in the system
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {selectableCount > 0 ? (
            <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 md:hidden">
              <input
                type="checkbox"
                checked={isAllSelected}
                onChange={onToggleSelectAll}
                className="h-4 w-4 rounded border-slate-300"
              />
              Select All
            </label>
          ) : null}
          <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs font-medium text-slate-700">
            Selected: {selectedCount}
          </span>
          <button
            type="button"
            disabled={isSendingApproval || selectedCount === 0}
            aria-busy={isSendingApproval}
            onClick={onSendForApproval}
            className="h-11 flex-1 cursor-pointer rounded-lg bg-[#113831] px-4 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#0c2924] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 sm:h-9 sm:flex-none"
          >
            {isSendingApproval ? 'Sending...' : 'Send for Reporting Approval'}
          </button>
        </div>
      </div>

      {/* Mobile card list (prevents forced horizontal table scrolling on narrow screens) */}
      <div className="divide-y divide-slate-200 md:hidden">
        {isLoading && gridEntries.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-slate-500">
            Loading weight entries...
          </p>
        ) : gridEntries.length > 0 ? (
          gridEntries.map((entry) => {
            const reportingApprovalStatus =
              entry.ReportingApprovalStatus ?? 'Pending';
            const isApprovalLocked = isReportingApprovalLocked(
              entry.ReportingApprovalStatus,
            );
            const highVariance = isEntryFlaggedForInstrumentation(entry);

            return (
              <article key={entry.EntryID} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      aria-label={`Select entry ${entry.EntryID}`}
                      checked={selectedEntryIdSet.has(entry.EntryID)}
                      disabled={isApprovalLocked}
                      onChange={() => onToggleEntrySelection(entry)}
                      className="h-5 w-5 rounded border-slate-300 disabled:opacity-40"
                    />
                    <div>
                      <p className="font-mono text-xs font-semibold text-slate-900">
                        #{entry.EntryID} · {entry.EntryDate ?? '-'}
                      </p>
                      <p className="text-xs text-slate-600">
                        Shift {entry.ShiftName ?? '-'} ·{' '}
                        {entry.WorkCenterName ?? '-'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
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
                      Difference
                    </p>
                    <span
                      title={
                        highVariance
                          ? 'Flagged for instrumentation review.'
                          : undefined
                      }
                      className={`mt-0.5 inline-flex rounded px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums ring-1 ring-inset ${getSavedEntryDifferenceBadgeClass(
                        entry.WeightDifference,
                        highVariance,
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
                <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-slate-50/50">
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
            No weight entries found.
          </p>
        )}
      </div>

      {/* Desktop end-to-end table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[1520px] border-collapse text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-medium uppercase tracking-wider text-slate-600">
            <tr>
              <th scope="col" className="w-12 px-4 py-3">
                <input
                  type="checkbox"
                  aria-label="Select all weight entries"
                  checked={isAllSelected}
                  disabled={selectableCount === 0}
                  onChange={onToggleSelectAll}
                  className="h-4 w-4 cursor-pointer rounded border-slate-300 disabled:cursor-not-allowed"
                />
              </th>
              <th scope="col" className="px-4 py-3">
                Entry ID
              </th>
              <th scope="col" className="px-4 py-3">
                Date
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
                  colSpan={16}
                  className="px-4 py-8 text-center text-sm text-slate-500"
                >
                  Loading weight entries...
                </td>
              </tr>
            ) : gridEntries.length > 0 ? (
              gridEntries.map((entry) => {
                const reportingApprovalStatus =
                  entry.ReportingApprovalStatus ?? 'Pending';
                const isApprovalLocked = isReportingApprovalLocked(
                  entry.ReportingApprovalStatus,
                );
                const highVariance = isEntryFlaggedForInstrumentation(entry);

                return (
                  <tr
                    key={entry.EntryID}
                    className="align-top transition-colors duration-150 hover:bg-slate-50/75"
                  >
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
                        onChange={() => onToggleEntrySelection(entry)}
                        className="h-4 w-4 cursor-pointer rounded border-slate-300 disabled:cursor-not-allowed disabled:opacity-40"
                      />
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold tabular-nums text-slate-900">
                      #{entry.EntryID}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-700">
                      {entry.EntryDate ?? '-'}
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
                    <td className="px-4 py-3 text-right">
                      <span
                        title={
                          highVariance
                            ? 'Flagged for instrumentation review.'
                            : undefined
                        }
                        className={`inline-flex min-w-18 justify-end rounded-md px-2 py-0.5 font-mono text-xs font-semibold tabular-nums ring-1 ring-inset ${getSavedEntryDifferenceBadgeClass(
                          entry.WeightDifference,
                          highVariance,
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
                  colSpan={16}
                  className="px-4 py-8 text-center text-sm text-slate-500"
                >
                  No weight entries found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
