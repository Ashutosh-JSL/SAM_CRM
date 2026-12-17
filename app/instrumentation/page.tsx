'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSession } from 'next-auth/react';
import AlertBanner from '@/app/components/AlertBanner';
import AppShell from '@/app/components/AppShell';
import StatusModal, { type StatusModalState } from '@/app/components/StatusModal';
import {
  HIGH_VARIANCE_THRESHOLD_KG,
  formatDecimal,
  formatEmployee,
  getApprovalStatusBadgeClass,
  getSavedEntryDifferenceBadgeClass,
  type WeightEntryRecord,
} from '@/app/lib/weightEntries';
import { hasInstrumentationRole } from '@/lib/roles';

type InstrumentationFilterStatus = 'All' | 'Pending' | 'Rectified';

type InstrumentationListResponse = {
  success?: boolean;
  message?: string;
  entries?: WeightEntryRecord[];
  toleranceKg?: number;
};

type InstrumentationRectifyResponse = {
  success?: boolean;
  message?: string;
  entryIds?: number[];
  remark?: string;
};

type InstrumentationRectifyControlsProps = {
  entry: WeightEntryRecord;
  remarkValue: string;
  rowError?: string;
  submittingKey: string | null;
  onChangeRemark: (value: string) => void;
  onRectify: () => void;
  variant: 'mobile' | 'desktop';
};

function getNormalizedInstrumentationStatus(
  entry: WeightEntryRecord,
): 'Pending' | 'Rectified' {
  return entry.InstrumentationStatus === 'Rectified' ? 'Rectified' : 'Pending';
}

function formatNormalizedStatus(status: string | null | undefined): string {
  return status?.trim() || 'Pending';
}

function InstrumentationRectifyControls({
  entry,
  remarkValue,
  rowError,
  submittingKey,
  onChangeRemark,
  onRectify,
  variant,
}: InstrumentationRectifyControlsProps) {
  const status = getNormalizedInstrumentationStatus(entry);
  const isRectified = status === 'Rectified';
  const rowSubmitKey = `entry-${entry.EntryID}`;
  const isSubmitting = submittingKey === rowSubmitKey;
  const isMobile = variant === 'mobile';

  return (
    <div
      className={
        isMobile
          ? 'mt-3 flex flex-col gap-2 border-t border-slate-100 pt-3'
          : 'flex min-w-60 flex-col items-stretch gap-1.5 text-left'
      }
    >
      <label htmlFor={`inst-remark-${variant}-${entry.EntryID}`} className="sr-only">
        Instrumentation remark for entry #{entry.EntryID}
      </label>
      <input
        id={`inst-remark-${variant}-${entry.EntryID}`}
        type="text"
        maxLength={500}
        value={remarkValue}
        onChange={(event) => onChangeRemark(event.target.value)}
        placeholder={
          isRectified
            ? 'Update rectification remark...'
            : 'Enter rectification remark (required)...'
        }
        className={
          isMobile
            ? 'h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-base text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-[#113831] focus:ring-2 focus:ring-[#113831]/15'
            : 'h-8 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-[#113831] focus:ring-2 focus:ring-[#113831]/15'
        }
      />

      <div className="flex items-center justify-end gap-1.5">
        <button
          type="button"
          disabled={submittingKey !== null}
          aria-busy={isSubmitting}
          onClick={onRectify}
          className={
            isMobile
              ? `min-h-[44px] w-full cursor-pointer rounded-lg px-3 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  isRectified
                    ? 'border border-emerald-200 bg-emerald-50 text-[#113831] hover:bg-emerald-100'
                    : 'bg-[#113831] text-white hover:bg-[#0c2924]'
                }`
              : `cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  isRectified
                    ? 'border border-emerald-200 bg-emerald-50 text-[#113831] hover:bg-emerald-100'
                    : 'bg-[#113831] text-white hover:bg-[#0c2924]'
                }`
          }
        >
          {isSubmitting
            ? 'Saving...'
            : isRectified
              ? 'Update Rectified'
              : 'Rectified'}
        </button>
      </div>

      {rowError ? (
        <p role="alert" className="text-xs font-medium text-red-700">
          {rowError}
        </p>
      ) : null}
    </div>
  );
}

export default function InstrumentationPage() {
  const { data: session } = useSession();
  const canAccessInstrumentation = hasInstrumentationRole(
    session?.user?.roles,
    session?.user?.roleIds,
  );

  const [entries, setEntries] = useState<WeightEntryRecord[]>([]);
  const [activeToleranceKg, setActiveToleranceKg] = useState<number>(
    HIGH_VARIANCE_THRESHOLD_KG,
  );
  const [statusFilter, setStatusFilter] =
    useState<InstrumentationFilterStatus>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEntryIds, setSelectedEntryIds] = useState<number[]>([]);
  const [remarkDrafts, setRemarkDrafts] = useState<Record<number, string>>({});
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({});
  const [batchRemark, setBatchRemark] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [submittingKey, setSubmittingKey] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [modal, setModal] = useState<StatusModalState | null>(null);

  const syncEntries = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch('/api/instrumentation', { signal });
      const data = (await response.json()) as InstrumentationListResponse;

      if (!response.ok) {
        throw new Error(
          data.message ?? 'Unable to load high-variance weight entries.',
        );
      }

      const nextEntries = data.entries ?? [];
      setEntries(nextEntries);
      if (
        typeof data.toleranceKg === 'number' &&
        Number.isFinite(data.toleranceKg) &&
        data.toleranceKg > 0
      ) {
        setActiveToleranceKg(data.toleranceKg);
      }
      const validIds = new Set(nextEntries.map((item) => item.EntryID));
      setSelectedEntryIds((current) =>
        current.filter((entryId) => validIds.has(entryId)),
      );
    } catch (loadError) {
      if (loadError instanceof DOMException && loadError.name === 'AbortError') {
        return;
      }

      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Unable to load high-variance weight entries.',
      );
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false);
      }
    }
  }, []);

  const loadEntries = useCallback(async () => {
    setIsLoading(true);
    setError('');
    await syncEntries();
  }, [syncEntries]);

  useEffect(() => {
    if (!canAccessInstrumentation) {
      return;
    }

    const controller = new AbortController();
    void syncEntries(controller.signal);
    return () => controller.abort();
  }, [canAccessInstrumentation, syncEntries]);

  const counts = useMemo(() => {
    let pending = 0;
    let rectified = 0;

    for (const entry of entries) {
      if (getNormalizedInstrumentationStatus(entry) === 'Rectified') {
        rectified += 1;
      } else {
        pending += 1;
      }
    }

    return {
      all: entries.length,
      pending,
      rectified,
    };
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return entries.filter((entry) => {
      const status = getNormalizedInstrumentationStatus(entry);
      if (statusFilter !== 'All' && status !== statusFilter) {
        return false;
      }

      if (!query) {
        return true;
      }

      const haystack = [
        String(entry.EntryID),
        entry.EntryDate ?? '',
        entry.ShiftName ?? '',
        entry.WorkCenterName ?? '',
        entry.EnteredBy ?? '',
        entry.EnteredByName ?? '',
        entry.OperationSignBy ?? '',
        entry.OperationSignByName ?? '',
        entry.QualitySignBy ?? '',
        entry.QualitySignByName ?? '',
        entry.QualityApprovalStatus ?? '',
        entry.ReportingEmployeeCode ?? '',
        entry.ReportingName ?? '',
        entry.ReportingApprovalStatus ?? '',
        entry.Remark ?? '',
        entry.InstrumentationRemark ?? '',
        entry.InstrumentationBy ?? '',
        entry.InstrumentationByName ?? '',
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(query);
    });
  }, [entries, searchQuery, statusFilter]);

  const filteredEntryIds = useMemo(
    () => filteredEntries.map((entry) => entry.EntryID),
    [filteredEntries],
  );

  const selectedIdSet = useMemo(
    () => new Set(selectedEntryIds),
    [selectedEntryIds],
  );

  const visibleSelectedIds = useMemo(
    () => filteredEntryIds.filter((entryId) => selectedIdSet.has(entryId)),
    [filteredEntryIds, selectedIdSet],
  );

  const isAllVisibleSelected =
    filteredEntryIds.length > 0 &&
    visibleSelectedIds.length === filteredEntryIds.length;

  const getEntryRemarkDraft = (entry: WeightEntryRecord): string => {
    const draft = remarkDrafts[entry.EntryID];
    return draft !== undefined ? draft : (entry.InstrumentationRemark ?? '');
  };

  const updateEntryRemarkDraft = (entryId: number, value: string) => {
    setRemarkDrafts((current) => ({ ...current, [entryId]: value }));
    setRowErrors((current) => {
      if (!current[entryId]) {
        return current;
      }
      const next = { ...current };
      delete next[entryId];
      return next;
    });
  };

  const toggleEntrySelection = (entryId: number) => {
    setSelectedEntryIds((current) =>
      current.includes(entryId)
        ? current.filter((id) => id !== entryId)
        : [...current, entryId],
    );
  };

  const toggleSelectAllVisible = () => {
    if (isAllVisibleSelected) {
      const visibleSet = new Set(filteredEntryIds);
      setSelectedEntryIds((current) =>
        current.filter((entryId) => !visibleSet.has(entryId)),
      );
      return;
    }

    setSelectedEntryIds((current) =>
      Array.from(new Set([...current, ...filteredEntryIds])),
    );
  };

  const handleRectify = async (entryIds: number[]) => {
    if (entryIds.length === 0) {
      return;
    }

    const isSingle = entryIds.length === 1;
    let remarkToSend = '';

    if (isSingle) {
      const targetId = entryIds[0];
      const entry = entries.find((item) => item.EntryID === targetId);
      remarkToSend = (
        remarkDrafts[targetId] !== undefined
          ? remarkDrafts[targetId]
          : (entry?.InstrumentationRemark ?? '')
      ).trim();

      if (!remarkToSend) {
        const msg =
          'Please enter a rectification remark before marking this entry rectified.';
        setRowErrors((current) => ({ ...current, [targetId]: msg }));
        setError(msg);
        return;
      }
    } else {
      remarkToSend = batchRemark.trim();
      if (!remarkToSend) {
        setError(
          'Please enter a batch rectification remark before marking selected entries rectified.',
        );
        return;
      }
    }

    const submitKey = isSingle ? `entry-${entryIds[0]}` : 'batch-Rectified';

    setSubmittingKey(submitKey);
    setError('');
    setMessage('');

    try {
      const response = await fetch('/api/instrumentation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entryIds,
          remark: remarkToSend,
        }),
      });

      const data = (await response.json()) as InstrumentationRectifyResponse;
      if (!response.ok) {
        const failureMsg =
          data.message ?? 'Unable to record instrumentation rectification.';
        setError(failureMsg);
        setModal({
          tone: 'error',
          title: 'Rectification Failed',
          message: failureMsg,
        });
        return;
      }

      const idSet = new Set(entryIds);
      setSelectedEntryIds((current) => current.filter((id) => !idSet.has(id)));
      setRemarkDrafts((current) => {
        const next = { ...current };
        for (const id of entryIds) {
          next[id] = remarkToSend;
        }
        return next;
      });
      setRowErrors((current) => {
        const next = { ...current };
        for (const id of entryIds) {
          delete next[id];
        }
        return next;
      });
      if (!isSingle) {
        setBatchRemark('');
      }

      await syncEntries();

      const successMessage =
        data.message ??
        `Marked ${entryIds.length} ${
          entryIds.length === 1 ? 'entry' : 'entries'
        } as Rectified.`;
      setMessage(successMessage);
      setModal({
        tone: 'success',
        title: 'Rectification Recorded',
        message: successMessage,
      });
    } catch {
      setError('Could not reach the instrumentation service.');
    } finally {
      setSubmittingKey(null);
    }
  };

  const closeModal = useCallback(() => setModal(null), []);

  const filterTabs: Array<{
    key: InstrumentationFilterStatus;
    label: string;
    count: number;
  }> = [
    { key: 'All', label: 'All Variance Entries', count: counts.all },
    { key: 'Pending', label: 'Pending', count: counts.pending },
    { key: 'Rectified', label: 'Rectified', count: counts.rectified },
  ];

  return (
    <AppShell pageTitle="Instrumentation">
      {(user) =>
        hasInstrumentationRole(user.roles, user.roleIds) ? (
          <section className="w-full px-4 py-6 sm:px-6 lg:px-8">
            <StatusModal modal={modal} onClose={closeModal} />

            <div className="mb-5 flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <h2 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
                  Instrumentation Rectification Queue
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Review entries flagged for Instrumentation (current threshold{' '}
                  {'±'}
                  {formatDecimal(activeToleranceKg)} kg), record corrective
                  remarks, and mark entries rectified.
                </p>
              </div>

              <div className="grid w-full grid-cols-3 divide-x divide-slate-200 rounded-xl border border-slate-200 bg-white shadow-xs sm:w-auto">
                <div className="px-4 py-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Pending
                  </p>
                  <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#c27803]">
                    {counts.pending}
                  </p>
                </div>
                <div className="px-4 py-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Rectified
                  </p>
                  <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#113831]">
                    {counts.rectified}
                  </p>
                </div>
                <div className="px-4 py-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Active Limit {'±'}
                    {formatDecimal(activeToleranceKg)} kg
                  </p>
                  <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900">
                    {counts.all}
                  </p>
                </div>
              </div>
            </div>

            <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-900">
              <span className="font-semibold">Parallel Variance Routing:</span>{' '}
              New weight entries with difference &ge; +
              {formatDecimal(activeToleranceKg)} kg or &le; -
              {formatDecimal(activeToleranceKg)} kg are routed to Instrumentation
              simultaneously alongside Reporting Manager and Quality review.
            </div>

            <AlertBanner tone="error" message={error} />
            <AlertBanner tone="success" message={message} />

            <section className="w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
                <div
                  role="tablist"
                  aria-label="Filter instrumentation entries by status"
                  className="flex flex-wrap gap-1.5"
                >
                  {filterTabs.map((tab) => {
                    const isActive = statusFilter === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setStatusFilter(tab.key)}
                        className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border px-3 text-xs font-semibold transition-colors sm:min-h-[36px] ${
                          isActive
                            ? 'border-[#113831] bg-[#113831] text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span>{tab.label}</span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                            isActive
                              ? 'bg-white/15 text-white'
                              : 'bg-white text-slate-600 ring-1 ring-slate-200'
                          }`}
                        >
                          {tab.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                  <div className="relative min-w-0 sm:w-60">
                    <label htmlFor="instrumentation-search" className="sr-only">
                      Search high-variance entries
                    </label>
                    <input
                      id="instrumentation-search"
                      type="search"
                      value={searchQuery}
                      onChange={(event) => setSearchQuery(event.target.value)}
                      placeholder="Search entry #, shift, work center..."
                      className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-base text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-[#113831] focus:ring-2 focus:ring-[#113831]/15 sm:h-9 sm:text-xs"
                    />
                  </div>

                  {filteredEntryIds.length > 0 ? (
                    <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 md:hidden">
                      <input
                        type="checkbox"
                        checked={isAllVisibleSelected}
                        onChange={toggleSelectAllVisible}
                        className="h-4 w-4 rounded border-slate-300"
                      />
                      Select All Visible
                    </label>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      htmlFor="instrumentation-batch-remark"
                      className="sr-only"
                    >
                      Batch rectification remark
                    </label>
                    <input
                      id="instrumentation-batch-remark"
                      type="text"
                      maxLength={500}
                      value={batchRemark}
                      onChange={(event) => setBatchRemark(event.target.value)}
                      placeholder="Batch remark (required for selected)"
                      className="h-11 min-w-44 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-base text-slate-900 outline-none placeholder:text-slate-400 focus:border-[#113831] focus:ring-2 focus:ring-[#113831]/15 sm:h-9 sm:flex-none sm:text-xs"
                    />
                    <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs font-medium text-slate-700">
                      Selected: {visibleSelectedIds.length}
                    </span>
                    <button
                      type="button"
                      disabled={
                        submittingKey !== null ||
                        visibleSelectedIds.length === 0
                      }
                      aria-busy={submittingKey === 'batch-Rectified'}
                      onClick={() => void handleRectify(visibleSelectedIds)}
                      className="h-11 flex-1 cursor-pointer rounded-lg bg-[#113831] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#0c2924] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 sm:h-9 sm:flex-none"
                    >
                      {submittingKey === 'batch-Rectified'
                        ? 'Rectifying...'
                        : 'Rectify Selected'}
                    </button>
                    <button
                      type="button"
                      disabled={isLoading || submittingKey !== null}
                      onClick={() => void loadEntries()}
                      className="h-11 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 sm:h-9"
                    >
                      {isLoading ? 'Refreshing...' : 'Refresh'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Mobile card layout */}
              <div className="divide-y divide-slate-200 md:hidden">
                {isLoading ? (
                  <div className="px-4 py-8 text-center text-sm text-slate-500">
                    Loading high-variance entries...
                  </div>
                ) : filteredEntries.length > 0 ? (
                  filteredEntries.map((entry) => {
                    const instStatus = getNormalizedInstrumentationStatus(entry);
                    const repStatus = formatNormalizedStatus(
                      entry.ReportingApprovalStatus,
                    );
                    const qualStatus = formatNormalizedStatus(
                      entry.QualityApprovalStatus,
                    );

                    return (
                      <article key={entry.EntryID} className="px-4 py-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5">
                            <input
                              type="checkbox"
                              aria-label={`Select entry #${entry.EntryID}`}
                              checked={selectedIdSet.has(entry.EntryID)}
                              onChange={() =>
                                toggleEntrySelection(entry.EntryID)
                              }
                              className="mt-0.5 h-5 w-5 cursor-pointer rounded border-slate-300"
                            />
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                                  #{entry.EntryID}
                                </span>
                                <span
                                  className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${getApprovalStatusBadgeClass(
                                    instStatus,
                                  )}`}
                                >
                                  {instStatus}
                                </span>
                              </div>
                              <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-500">
                                {entry.EntryDate ?? '-'} ·{' '}
                                {entry.ShiftName ?? '-'}
                              </p>
                              <p className="text-xs font-medium text-slate-700">
                                {entry.WorkCenterName ?? '-'}
                              </p>
                            </div>
                          </div>

                          <span
                            className={`inline-flex shrink-0 rounded-md px-2.5 py-1 font-mono text-xs font-semibold tabular-nums ring-1 ring-inset ${getSavedEntryDifferenceBadgeClass(
                              entry.WeightDifference,
                              true,
                            )}`}
                          >
                            Diff: {formatDecimal(entry.WeightDifference)} kg
                          </span>
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-slate-100 bg-slate-50/75 p-2.5 text-xs">
                          <div>
                            <span className="block text-[11px] uppercase tracking-wider text-slate-500">
                              Standard
                            </span>
                            <span className="font-mono font-semibold tabular-nums text-slate-900">
                              {formatDecimal(entry.StandardWeight)} kg
                            </span>
                          </div>
                          <div>
                            <span className="block text-[11px] uppercase tracking-wider text-slate-500">
                              Actual
                            </span>
                            <span className="font-mono font-semibold tabular-nums text-slate-900">
                              {formatDecimal(entry.ActualWeight)} kg
                            </span>
                          </div>
                        </div>

                        <dl className="mt-3 grid grid-cols-1 gap-2 text-xs text-slate-600">
                          <div>
                            <dt className="inline font-medium text-slate-700">
                              Operation Sign:{' '}
                            </dt>
                            <dd className="inline">
                              {formatEmployee(
                                entry.OperationSignBy,
                                entry.OperationSignByName,
                              )}
                            </dd>
                          </div>
                          <div>
                            <dt className="inline font-medium text-slate-700">
                              Reporting Review:{' '}
                            </dt>
                            <dd className="inline">
                              {formatEmployee(
                                entry.ReportingEmployeeCode,
                                entry.ReportingName,
                              )}{' '}
                              <span
                                className={`ml-1 inline-flex rounded px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${getApprovalStatusBadgeClass(
                                  repStatus,
                                )}`}
                              >
                                {repStatus}
                              </span>
                            </dd>
                            {entry.ReportingApprovalRemark ? (
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                Remark: {entry.ReportingApprovalRemark}
                              </p>
                            ) : null}
                          </div>
                          <div>
                            <dt className="inline font-medium text-slate-700">
                              Quality Review:{' '}
                            </dt>
                            <dd className="inline">
                              {formatEmployee(
                                entry.QualitySignBy,
                                entry.QualitySignByName,
                              )}{' '}
                              <span
                                className={`ml-1 inline-flex rounded px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${getApprovalStatusBadgeClass(
                                  qualStatus,
                                )}`}
                              >
                                {qualStatus}
                              </span>
                            </dd>
                            {entry.QualityApprovalRemark ? (
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                Remark: {entry.QualityApprovalRemark}
                              </p>
                            ) : null}
                          </div>
                          {entry.Remark ? (
                            <div>
                              <dt className="inline font-medium text-slate-700">
                                Entry Remark:{' '}
                              </dt>
                              <dd className="inline">{entry.Remark}</dd>
                            </div>
                          ) : null}
                          {entry.InstrumentationBy ||
                          entry.InstrumentationDt ? (
                            <div>
                              <dt className="inline font-medium text-slate-700">
                                Rectified By:{' '}
                              </dt>
                              <dd className="inline font-mono tabular-nums">
                                {formatEmployee(
                                  entry.InstrumentationBy,
                                  entry.InstrumentationByName,
                                )}
                                {entry.InstrumentationDt
                                  ? ` · ${entry.InstrumentationDt}`
                                  : ''}
                              </dd>
                            </div>
                          ) : null}
                        </dl>

                        <InstrumentationRectifyControls
                          entry={entry}
                          remarkValue={getEntryRemarkDraft(entry)}
                          rowError={rowErrors[entry.EntryID]}
                          submittingKey={submittingKey}
                          onChangeRemark={(value) =>
                            updateEntryRemarkDraft(entry.EntryID, value)
                          }
                          onRectify={() => void handleRectify([entry.EntryID])}
                          variant="mobile"
                        />
                      </article>
                    );
                  })
                ) : (
                  <div className="px-4 py-8 text-center text-sm text-slate-500">
                    No high-variance entries match the selected filter.
                  </div>
                )}
              </div>

              {/* Desktop full-width table layout */}
              <div className="hidden w-full overflow-x-auto md:block">
                <table className="w-full min-w-[1160px] divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th scope="col" className="w-10 px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label="Select all visible high-variance entries"
                          checked={isAllVisibleSelected}
                          onChange={toggleSelectAllVisible}
                          className="h-4 w-4 cursor-pointer rounded border-slate-300"
                        />
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Entry #
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Date
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Shift / Work Center
                      </th>
                      <th scope="col" className="px-4 py-3 text-right">
                        Std (kg)
                      </th>
                      <th scope="col" className="px-4 py-3 text-right">
                        Actual (kg)
                      </th>
                      <th scope="col" className="px-4 py-3 text-right">
                        Diff (kg)
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Reporting Review
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Quality Review
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Instrumentation
                      </th>
                      <th scope="col" className="px-4 py-3 text-right">
                        Remarks &amp; Rectification
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {isLoading ? (
                      <tr>
                        <td
                          colSpan={11}
                          className="px-4 py-8 text-center text-sm text-slate-500"
                        >
                          Loading high-variance entries...
                        </td>
                      </tr>
                    ) : filteredEntries.length > 0 ? (
                      filteredEntries.map((entry) => {
                        const instStatus =
                          getNormalizedInstrumentationStatus(entry);
                        const repStatus = formatNormalizedStatus(
                          entry.ReportingApprovalStatus,
                        );
                        const qualStatus = formatNormalizedStatus(
                          entry.QualityApprovalStatus,
                        );

                        return (
                          <tr
                            key={entry.EntryID}
                            className="transition-colors duration-150 hover:bg-slate-50/75"
                          >
                            <td className="px-4 py-3">
                              <input
                                type="checkbox"
                                aria-label={`Select entry #${entry.EntryID}`}
                                checked={selectedIdSet.has(entry.EntryID)}
                                onChange={() =>
                                  toggleEntrySelection(entry.EntryID)
                                }
                                className="h-4 w-4 cursor-pointer rounded border-slate-300"
                              />
                            </td>
                            <td className="px-4 py-3 font-mono text-xs font-semibold tabular-nums text-slate-900">
                              #{entry.EntryID}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-700">
                              {entry.EntryDate ?? '-'}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-700">
                              <div className="font-medium text-slate-900">
                                {entry.WorkCenterName ?? '-'}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {entry.ShiftName ?? '-'} ·{' '}
                                {formatEmployee(
                                  entry.OperationSignBy,
                                  entry.OperationSignByName,
                                )}
                              </div>
                              {entry.Remark ? (
                                <div className="mt-0.5 max-w-44 text-[11px] text-slate-500">
                                  Note: {entry.Remark}
                                </div>
                              ) : null}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                              {formatDecimal(entry.StandardWeight)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                              {formatDecimal(entry.ActualWeight)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <span
                                className={`inline-flex min-w-18 justify-end rounded-md px-2 py-0.5 font-mono text-xs font-semibold tabular-nums ring-1 ring-inset ${getSavedEntryDifferenceBadgeClass(
                                  entry.WeightDifference,
                                  true,
                                )}`}
                              >
                                {formatDecimal(entry.WeightDifference)}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-700">
                              <div className="flex flex-col items-start gap-1">
                                <span>
                                  {formatEmployee(
                                    entry.ReportingEmployeeCode,
                                    entry.ReportingName,
                                  )}
                                </span>
                                <span
                                  className={`inline-flex rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${getApprovalStatusBadgeClass(
                                    repStatus,
                                  )}`}
                                >
                                  {repStatus}
                                </span>
                                {entry.ReportingApprovalRemark ? (
                                  <span className="max-w-40 text-[11px] text-slate-500">
                                    {entry.ReportingApprovalRemark}
                                  </span>
                                ) : null}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-700">
                              <div className="flex flex-col items-start gap-1">
                                <span>
                                  {formatEmployee(
                                    entry.QualitySignBy,
                                    entry.QualitySignByName,
                                  )}
                                </span>
                                <span
                                  className={`inline-flex rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${getApprovalStatusBadgeClass(
                                    qualStatus,
                                  )}`}
                                >
                                  {qualStatus}
                                </span>
                                {entry.QualityApprovalRemark ? (
                                  <span className="max-w-40 text-[11px] text-slate-500">
                                    {entry.QualityApprovalRemark}
                                  </span>
                                ) : null}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-700">
                              <div className="flex flex-col items-start gap-1">
                                <span
                                  className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${getApprovalStatusBadgeClass(
                                    instStatus,
                                  )}`}
                                >
                                  {instStatus}
                                </span>
                                {entry.InstrumentationRemark ? (
                                  <span className="max-w-44 text-[11px] text-slate-600">
                                    {entry.InstrumentationRemark}
                                  </span>
                                ) : null}
                                {entry.InstrumentationBy ||
                                entry.InstrumentationDt ? (
                                  <span className="font-mono text-[11px] tabular-nums text-slate-500">
                                    {formatEmployee(
                                      entry.InstrumentationBy,
                                      entry.InstrumentationByName,
                                    )}
                                    {entry.InstrumentationDt
                                      ? ` · ${entry.InstrumentationDt}`
                                      : ''}
                                  </span>
                                ) : null}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <InstrumentationRectifyControls
                                entry={entry}
                                remarkValue={getEntryRemarkDraft(entry)}
                                rowError={rowErrors[entry.EntryID]}
                                submittingKey={submittingKey}
                                onChangeRemark={(value) =>
                                  updateEntryRemarkDraft(entry.EntryID, value)
                                }
                                onRectify={() =>
                                  void handleRectify([entry.EntryID])
                                }
                                variant="desktop"
                              />
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td
                          colSpan={11}
                          className="px-4 py-8 text-center text-sm text-slate-500"
                        >
                          No high-variance entries match the selected filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </section>
        ) : (
          <section className="w-full px-4 py-6 sm:px-6 lg:px-8">
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-medium text-red-800"
            >
              Instrumentation role (Role ID 6) access is required to open
              Instrumentation.
            </div>
          </section>
        )
      }
    </AppShell>
  );
}
