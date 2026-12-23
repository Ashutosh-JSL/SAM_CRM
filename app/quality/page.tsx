'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSession } from 'next-auth/react';
import AlertBanner from '@/app/components/AlertBanner';
import AppShell from '@/app/components/AppShell';
import CustomSelect from '@/app/components/CustomSelect';
import ExportExcelButton from '@/app/components/ExportExcelButton';
import { DateRangePicker } from '@/app/components/date-range-picker';
import StatusModal, {
  type StatusModalState,
} from '@/app/components/StatusModal';
import {
  exportQualitySamplesExcel,
  formatExcelDateRange,
  resolveExcelFilterLabel,
} from '@/app/lib/excelExport';
import {
  FILTER_ALL_VALUE,
  HIGH_VARIANCE_THRESHOLD_KG,
  buildDistinctTextOptions,
  formatDecimal,
  formatEmployee,
  getApprovalStatusBadgeClass,
  getEntryDifferenceBadgeClass,
  matchesEntryDateRange,
  matchesTextFilter,
  normalizeDateRangeKeys,
  resolveEntryToleranceKg,
  splitEntryDateTime,
  type WeightEntryRecord,
} from '@/app/lib/weightEntries';
import { hasQualityRole } from '@/lib/roles';

type QualitySamplesResponse = {
  success?: boolean;
  message?: string;
  samples?: WeightEntryRecord[];
  toleranceKg?: number;
};

type QualityDecision = 'Approved' | 'Rejected';
type QualityFilterStatus = 'All' | 'Pending' | QualityDecision;

type QualityDecisionResponse = {
  success?: boolean;
  message?: string;
  entryIds?: number[];
  decision?: QualityDecision;
};

function getNormalizedQualityStatus(
  entry: WeightEntryRecord,
): 'Pending' | QualityDecision {
  if (
    entry.QualityApprovalStatus === 'Approved' ||
    entry.QualityApprovalStatus === 'Rejected'
  ) {
    return entry.QualityApprovalStatus;
  }
  return 'Pending';
}

function QualityDecisionButtons({
  entry,
  remarkValue,
  rowError,
  submittingKey,
  onChangeRemark,
  onDecision,
  variant,
}: {
  entry: WeightEntryRecord;
  remarkValue: string;
  rowError?: string;
  submittingKey: string | null;
  onChangeRemark: (nextRemark: string) => void;
  onDecision: (entryIds: number[], decision: QualityDecision) => void;
  variant: 'mobile' | 'desktop';
}) {
  const status = getNormalizedQualityStatus(entry);
  const isBusy = submittingKey !== null;
  const approveKey = `single-${entry.EntryID}-Approved`;
  const rejectKey = `single-${entry.EntryID}-Rejected`;
  const baseClass =
    variant === 'mobile'
      ? 'inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center rounded-lg px-3 text-xs font-semibold transition-colors disabled:cursor-not-allowed'
      : 'inline-flex h-8 cursor-pointer items-center justify-center rounded-md px-2.5 text-xs font-medium transition-colors disabled:cursor-not-allowed';

  return (
    <div
      className={
        variant === 'mobile' ? 'space-y-2 pt-1' : 'min-w-64 space-y-1.5 text-left'
      }
    >
      <input
        id={`quality-remark-${variant}-${entry.EntryID}`}
        type="text"
        maxLength={500}
        disabled={isBusy}
        aria-label={`Quality remark for sample #${entry.EntryID}`}
        aria-invalid={Boolean(rowError)}
        value={remarkValue}
        onChange={(event) => onChangeRemark(event.target.value)}
        placeholder="Quality remark (required on reject)"
        className={
          variant === 'mobile'
            ? `h-11 w-full rounded-lg border bg-white px-3 text-base text-slate-900 outline-none placeholder:text-slate-400 ${
                rowError
                  ? 'border-red-400 focus:border-red-500 focus:ring-2 focus:ring-red-100'
                  : 'border-slate-200 focus:border-[#1e3a5f]'
              }`
            : `h-8 w-full rounded-md border bg-white px-2.5 text-xs text-slate-900 outline-none placeholder:text-slate-400 ${
                rowError
                  ? 'border-red-400 focus:border-red-500 focus:ring-2 focus:ring-red-100'
                  : 'border-slate-200 focus:border-[#1e3a5f] focus:ring-2 focus:ring-[#1e3a5f]/15'
              }`
        }
      />
      {rowError ? (
        <p role="alert" className="text-[11px] font-medium text-red-700">
          {rowError}
        </p>
      ) : null}
      <div
        className={
          variant === 'mobile'
            ? 'grid grid-cols-2 gap-2'
            : 'flex items-center justify-end gap-1.5'
        }
      >
        <button
          type="button"
          disabled={isBusy || status === 'Approved'}
          aria-busy={submittingKey === approveKey}
          aria-label={`Approve sample #${entry.EntryID}`}
          onClick={() => onDecision([entry.EntryID], 'Approved')}
          className={`${baseClass} ${
            status === 'Approved'
              ? 'border border-emerald-200 bg-gradient-to-b from-emerald-50 to-emerald-100/70 text-emerald-700 opacity-75'
              : 'bg-gradient-to-b from-[#254773] to-[#193252] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] hover:from-[#1f3d63] hover:to-[#13263f] disabled:from-transparent disabled:to-transparent disabled:bg-slate-300 disabled:text-slate-600 disabled:shadow-none'
          }`}
        >
          {submittingKey === approveKey
            ? 'Approving...'
            : status === 'Approved'
              ? 'Approved'
              : 'Approve'}
        </button>
        <button
          type="button"
          disabled={isBusy || status === 'Rejected'}
          aria-busy={submittingKey === rejectKey}
          aria-label={`Reject sample #${entry.EntryID}`}
          onClick={() => onDecision([entry.EntryID], 'Rejected')}
          className={`${baseClass} ${
            status === 'Rejected'
              ? 'border border-red-200 bg-red-100 text-red-800 opacity-75'
              : 'border border-red-200 bg-red-50/70 text-red-700 hover:bg-red-100 disabled:opacity-50'
          }`}
        >
          {submittingKey === rejectKey
            ? 'Rejecting...'
            : status === 'Rejected'
              ? 'Rejected'
              : 'Reject'}
        </button>
      </div>
    </div>
  );
}

export default function QualityPage() {
  const { data: session } = useSession();
  const canAccessQuality = hasQualityRole(
    session?.user?.roles,
    session?.user?.roleIds,
  );

  const [samples, setSamples] = useState<WeightEntryRecord[]>([]);
  const [activeToleranceKg, setActiveToleranceKg] = useState<number>(
    HIGH_VARIANCE_THRESHOLD_KG,
  );
  const [statusFilter, setStatusFilter] = useState<QualityFilterStatus>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [startDate, setStartDate] = useState<Date | undefined>(undefined);
  const [endDate, setEndDate] = useState<Date | undefined>(undefined);
  const [shiftFilter, setShiftFilter] = useState(FILTER_ALL_VALUE);
  const [workCenterFilter, setWorkCenterFilter] = useState(FILTER_ALL_VALUE);
  const [functionFilter, setFunctionFilter] = useState(FILTER_ALL_VALUE);
  const [selectedEntryIds, setSelectedEntryIds] = useState<number[]>([]);
  const [remarkDrafts, setRemarkDrafts] = useState<Record<number, string>>({});
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({});
  const [batchRemark, setBatchRemark] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [submittingKey, setSubmittingKey] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [modal, setModal] = useState<StatusModalState | null>(null);

  const applySamplesData = useCallback((data: QualitySamplesResponse) => {
    const nextSamples = data.samples ?? [];
    setSamples(nextSamples);
    if (
      typeof data.toleranceKg === 'number' &&
      Number.isFinite(data.toleranceKg) &&
      data.toleranceKg > 0
    ) {
      setActiveToleranceKg(data.toleranceKg);
    }
    const validIds = new Set(nextSamples.map((item) => item.EntryID));
    setSelectedEntryIds((current) =>
      current.filter((entryId) => validIds.has(entryId)),
    );
  }, []);

  const fetchQualitySamplesData = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch('/api/quality', { signal });
    const data = (await response.json()) as QualitySamplesResponse;

    if (!response.ok) {
      throw new Error(data.message ?? 'Unable to load quality samples.');
    }

    return data;
  }, []);

  const loadSamples = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const data = await fetchQualitySamplesData();
      applySamplesData(data);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Unable to load quality samples.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [applySamplesData, fetchQualitySamplesData]);

  useEffect(() => {
    if (!canAccessQuality) {
      return;
    }

    let cancelled = false;
    const controller = new AbortController();

    fetchQualitySamplesData(controller.signal)
      .then((data) => {
        if (!cancelled && !controller.signal.aborted) {
          applySamplesData(data);
        }
      })
      .catch((loadError) => {
        if (
          cancelled ||
          controller.signal.aborted ||
          (loadError instanceof DOMException && loadError.name === 'AbortError')
        ) {
          return;
        }

        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Unable to load quality samples.',
        );
      })
      .finally(() => {
        if (!cancelled && !controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [applySamplesData, canAccessQuality, fetchQualitySamplesData]);

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;

    for (const sample of samples) {
      const status = getNormalizedQualityStatus(sample);
      if (status === 'Approved') {
        approved += 1;
      } else if (status === 'Rejected') {
        rejected += 1;
      } else {
        pending += 1;
      }
    }

    return {
      all: samples.length,
      pending,
      approved,
      rejected,
    };
  }, [samples]);

  const shiftOptions = useMemo(
    () =>
      buildDistinctTextOptions(
        samples.map((sample) => sample.ShiftName),
        'All shifts',
      ),
    [samples],
  );

  const workCenterOptions = useMemo(
    () =>
      buildDistinctTextOptions(
        samples.map((sample) => sample.WorkCenterName),
        'All work centers',
      ),
    [samples],
  );

  const functionOptions = useMemo(
    () =>
      buildDistinctTextOptions(
        samples.map((sample) => sample.FunctionName),
        'All functions',
      ),
    [samples],
  );

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (searchQuery.trim()) count += 1;
    if (startDate || endDate) count += 1;
    if (shiftFilter) count += 1;
    if (workCenterFilter) count += 1;
    if (functionFilter) count += 1;
    return count;
  }, [
    endDate,
    functionFilter,
    searchQuery,
    shiftFilter,
    startDate,
    workCenterFilter,
  ]);

  const clearAllFilters = () => {
    setSearchQuery('');
    setStartDate(undefined);
    setEndDate(undefined);
    setShiftFilter(FILTER_ALL_VALUE);
    setWorkCenterFilter(FILTER_ALL_VALUE);
    setFunctionFilter(FILTER_ALL_VALUE);
  };

  const filteredSamples = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const { startKey, endKey } = normalizeDateRangeKeys(startDate, endDate);

    return samples.filter((sample) => {
      const status = getNormalizedQualityStatus(sample);
      if (statusFilter !== 'All' && status !== statusFilter) {
        return false;
      }

      if (!matchesEntryDateRange(sample.EntryDate, startKey, endKey)) {
        return false;
      }

      if (!matchesTextFilter(sample.ShiftName, shiftFilter)) {
        return false;
      }

      if (!matchesTextFilter(sample.WorkCenterName, workCenterFilter)) {
        return false;
      }

      if (!matchesTextFilter(sample.FunctionName, functionFilter)) {
        return false;
      }

      if (!query) {
        return true;
      }

      const searchable = [
        String(sample.EntryID),
        sample.EntryDate,
        sample.ShiftName,
        sample.WorkCenterName,
        sample.FunctionName,
        sample.EnteredBy,
        sample.EnteredByName,
        sample.OperationSignBy,
        sample.OperationSignByName,
        sample.Remark,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return searchable.includes(query);
    });
  }, [
    endDate,
    functionFilter,
    samples,
    searchQuery,
    shiftFilter,
    startDate,
    statusFilter,
    workCenterFilter,
  ]);

  const filteredSampleIds = useMemo(
    () => filteredSamples.map((sample) => sample.EntryID),
    [filteredSamples],
  );

  const selectedIdSet = useMemo(
    () => new Set(selectedEntryIds),
    [selectedEntryIds],
  );

  const visibleSelectedIds = useMemo(
    () => filteredSampleIds.filter((entryId) => selectedIdSet.has(entryId)),
    [filteredSampleIds, selectedIdSet],
  );

  const isAllVisibleSelected =
    filteredSampleIds.length > 0 &&
    filteredSampleIds.every((entryId) => selectedIdSet.has(entryId));

  const toggleSampleSelection = (entryId: number) => {
    setSelectedEntryIds((current) =>
      current.includes(entryId)
        ? current.filter((id) => id !== entryId)
        : [...current, entryId],
    );
  };

  const toggleSelectAllVisible = () => {
    setSelectedEntryIds((current) => {
      if (isAllVisibleSelected) {
        return current.filter((id) => !filteredSampleIds.includes(id));
      }
      return Array.from(new Set([...current, ...filteredSampleIds]));
    });
  };

  const getSampleRemark = (sample: WeightEntryRecord) =>
    remarkDrafts[sample.EntryID] ?? sample.QualityApprovalRemark ?? '';

  const updateSampleRemark = (entryId: number, value: string) => {
    setRemarkDrafts((current) => ({ ...current, [entryId]: value }));
    if (rowErrors[entryId] && value.trim()) {
      setRowErrors((current) => {
        const next = { ...current };
        delete next[entryId];
        return next;
      });
    }
  };

  const handleDecision = async (
    entryIds: number[],
    decision: QualityDecision,
  ) => {
    if (entryIds.length === 0) {
      setError('Select at least one sample before saving a decision.');
      return;
    }

    const isBatch = entryIds.length > 1;
    const singleTarget = !isBatch
      ? samples.find((item) => item.EntryID === entryIds[0])
      : undefined;
    const rawRemark = isBatch
      ? batchRemark
      : singleTarget
        ? getSampleRemark(singleTarget)
        : '';
    const trimmedRemark = rawRemark.trim();

    if (decision === 'Rejected' && !trimmedRemark) {
      if (isBatch) {
        setError(
          'Please enter a batch quality remark before rejecting selected samples.',
        );
        document.getElementById('quality-batch-remark')?.focus();
      } else {
        const targetId = entryIds[0];
        setRowErrors((current) => ({
          ...current,
          [targetId]: 'Remark is required when rejecting.',
        }));
      }
      return;
    }

    const requestKey =
      entryIds.length === 1
        ? `single-${entryIds[0]}-${decision}`
        : `batch-${decision}`;

    setError('');
    setMessage('');
    setSubmittingKey(requestKey);

    try {
      const response = await fetch('/api/quality', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          entryIds,
          decision,
          remark: trimmedRemark || undefined,
        }),
      });
      const data = (await response.json()) as QualityDecisionResponse;

      if (!response.ok) {
        setError(data.message ?? 'Unable to update quality approval.');
        return;
      }

      const processedSet = new Set(entryIds);
      setSamples((current) =>
        current.map((item) =>
          processedSet.has(item.EntryID)
            ? {
                ...item,
                QualityApprovalStatus: decision,
                QualityApprovalRemark: trimmedRemark || null,
              }
            : item,
        ),
      );
      setSelectedEntryIds((current) =>
        current.filter((id) => !processedSet.has(id)),
      );
      setRemarkDrafts((current) => {
        const next = { ...current };
        for (const id of entryIds) {
          delete next[id];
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
      if (isBatch) {
        setBatchRemark('');
      }
      const confirmationMessage =
        data.message ??
        `${entryIds.length} sample${entryIds.length === 1 ? '' : 's'} marked as ${decision.toLowerCase()}.`;
      setModal({
        title: `Sample ${decision}`,
        message: confirmationMessage,
        tone: 'success',
      });
      await loadSamples();
    } catch {
      setError('Could not reach the quality approval service.');
    } finally {
      setSubmittingKey(null);
    }
  };

  const closeModal = useCallback(() => setModal(null), []);

  const filterTabs: Array<{
    key: QualityFilterStatus;
    label: string;
    count: number;
  }> = [
    { key: 'All', label: 'All Samples', count: counts.all },
    { key: 'Pending', label: 'Pending', count: counts.pending },
    { key: 'Approved', label: 'Approved', count: counts.approved },
    { key: 'Rejected', label: 'Rejected', count: counts.rejected },
  ];

  return (
    <AppShell pageTitle="Quality Approval">
      {(user) =>
        hasQualityRole(user.roles, user.roleIds) ? (
          <section className="w-full px-4 py-6 sm:px-6 lg:px-8">
            <StatusModal modal={modal} onClose={closeModal} />

            <div className="mb-6 flex flex-col gap-4 border-b border-[#dce2ea] pb-5 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <h2 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
                  Quality Approval Queue
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Review weight entry samples assigned to you as Quality Sign By
                  and approve or reject each sample.
                </p>
              </div>

              <div className="grid w-full grid-cols-2 divide-x divide-y divide-[#dce2ea] rounded-xl border border-[#dce2ea] bg-gradient-to-b from-white to-[#f6f8fc] shadow-xs sm:w-auto sm:grid-cols-4 sm:divide-y-0">
                <div className="px-4 py-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Pending
                  </p>
                  <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-amber-700">
                    {counts.pending}
                  </p>
                </div>
                <div className="px-4 py-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Approved
                  </p>
                  <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#1e3a5f]">
                    {counts.approved}
                  </p>
                </div>
                <div className="px-4 py-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Rejected
                  </p>
                  <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-red-700">
                    {counts.rejected}
                  </p>
                </div>
                <div className="px-4 py-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Total
                  </p>
                  <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900">
                    {counts.all}
                  </p>
                </div>
              </div>
            </div>

            <AlertBanner tone="error" message={error} />
            <AlertBanner tone="success" message={message} />

            <section className="w-full overflow-hidden rounded-xl border border-[#dce2ea] bg-gradient-to-b from-white to-[#fafcfe] shadow-xs">
              <div className="flex flex-col gap-3 border-b border-[#dce2ea] bg-gradient-to-b from-white to-[#f6f8fc] px-4 py-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
                <div
                  role="tablist"
                  aria-label="Filter quality samples by status"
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
                        className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border px-3 text-xs font-semibold transition-all sm:min-h-[36px] ${
                          isActive
                            ? 'border-[#1e3a5f] bg-gradient-to-b from-[#254773] to-[#193252] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]'
                            : 'border-slate-200 bg-gradient-to-b from-white to-slate-50 text-slate-700 hover:from-slate-50 hover:to-slate-100'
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

                <div className="flex flex-wrap items-center gap-2">
                  <label htmlFor="quality-batch-remark" className="sr-only">
                    Batch remark for selected samples
                  </label>
                  <input
                    id="quality-batch-remark"
                    type="text"
                    maxLength={500}
                    value={batchRemark}
                    onChange={(event) => setBatchRemark(event.target.value)}
                    placeholder="Batch remark (required to reject)"
                    className="h-11 min-w-44 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-base text-slate-900 outline-none placeholder:text-slate-400 focus:border-[#1e3a5f] focus:ring-2 focus:ring-[#1e3a5f]/15 sm:h-9 sm:flex-none sm:text-xs"
                  />
                  <span className="rounded-md border border-slate-200 bg-[#f0f3f7] px-2.5 py-1.5 font-mono text-xs font-medium text-slate-700">
                    Selected: {visibleSelectedIds.length}
                  </span>
                  <button
                    type="button"
                    disabled={
                      submittingKey !== null ||
                      visibleSelectedIds.length === 0
                    }
                    aria-busy={submittingKey === 'batch-Approved'}
                    onClick={() =>
                      void handleDecision(visibleSelectedIds, 'Approved')
                    }
                    className="h-11 flex-1 cursor-pointer rounded-lg bg-gradient-to-b from-[#254773] to-[#193252] px-3.5 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all hover:from-[#1f3d63] hover:to-[#13263f] disabled:cursor-not-allowed disabled:from-transparent disabled:to-transparent disabled:bg-slate-300 disabled:text-slate-600 disabled:shadow-none sm:h-9 sm:flex-none"
                  >
                    {submittingKey === 'batch-Approved'
                      ? 'Approving...'
                      : 'Approve Selected'}
                  </button>
                  <button
                    type="button"
                    disabled={
                      submittingKey !== null ||
                      visibleSelectedIds.length === 0
                    }
                    aria-busy={submittingKey === 'batch-Rejected'}
                    onClick={() =>
                      void handleDecision(visibleSelectedIds, 'Rejected')
                    }
                    className="h-11 flex-1 cursor-pointer rounded-lg border border-red-200 bg-red-50 px-3.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50 sm:h-9 sm:flex-none"
                  >
                    {submittingKey === 'batch-Rejected'
                      ? 'Rejecting...'
                      : 'Reject Selected'}
                  </button>
                </div>
              </div>

              {/* Search, Date Range, Shift, Work Center & Function Filter Toolbar */}
              <div className="space-y-2.5 border-b border-[#dce2ea] bg-gradient-to-b from-[#f6f8fc] to-[#eef2f7] px-4 py-3 sm:px-5">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[minmax(200px,1.2fr)_minmax(190px,1fr)_minmax(145px,0.75fr)_minmax(170px,0.85fr)_minmax(170px,0.85fr)]">
                  <div className="min-w-0">
                    <label
                      htmlFor="quality-search"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-600"
                    >
                      Search
                    </label>
                    <input
                      id="quality-search"
                      type="search"
                      value={searchQuery}
                      onChange={(event) => setSearchQuery(event.target.value)}
                      placeholder="Search entry #, shift, work center..."
                      className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-base text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-[#1e3a5f] focus:ring-2 focus:ring-[#1e3a5f]/15 sm:h-9 sm:text-xs"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="quality-date-range"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-600"
                    >
                      Date Range
                    </label>
                    <DateRangePicker
                      id="quality-date-range"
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
                      htmlFor="quality-shift-filter"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-600"
                    >
                      Shift
                    </label>
                    <CustomSelect
                      id="quality-shift-filter"
                      ariaLabel="Filter quality samples by shift"
                      options={shiftOptions}
                      value={shiftFilter}
                      onChange={setShiftFilter}
                      placeholder="All shifts"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="quality-work-center-filter"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-600"
                    >
                      Work Center
                    </label>
                    <CustomSelect
                      id="quality-work-center-filter"
                      ariaLabel="Filter quality samples by work center"
                      options={workCenterOptions}
                      value={workCenterFilter}
                      onChange={setWorkCenterFilter}
                      placeholder="All work centers"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="quality-function-filter"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-600"
                    >
                      Function
                    </label>
                    <CustomSelect
                      id="quality-function-filter"
                      ariaLabel="Filter quality samples by function"
                      options={functionOptions}
                      value={functionFilter}
                      onChange={setFunctionFilter}
                      placeholder="All functions"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2 text-slate-600">
                    <span>
                      Showing{' '}
                      <span className="font-mono font-semibold text-slate-900">
                        {filteredSamples.length}
                      </span>{' '}
                      of{' '}
                      <span className="font-mono font-semibold text-slate-900">
                        {samples.length}
                      </span>
                    </span>
                    {filteredSampleIds.length > 0 ? (
                      <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 md:hidden">
                        <input
                          type="checkbox"
                          checked={isAllVisibleSelected}
                          onChange={toggleSelectAllVisible}
                          className="h-4 w-4 rounded border-slate-300"
                        />
                        Select All Visible
                      </label>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {activeFilterCount > 0 ? (
                      <button
                        type="button"
                        onClick={clearAllFilters}
                        className="h-8 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-[#1e3a5f] hover:text-[#1e3a5f]"
                      >
                        Clear filters ({activeFilterCount})
                      </button>
                    ) : null}
                    <ExportExcelButton
                      count={filteredSamples.length}
                      onClick={() =>
                        exportQualitySamplesExcel(filteredSamples, {
                          totalCount: samples.length,
                          toleranceKg: activeToleranceKg,
                          filters: [
                            {
                              label: 'Status',
                              value:
                                statusFilter !== 'All' ? statusFilter : '',
                            },
                            {
                              label: 'Date Range',
                              value: formatExcelDateRange(startDate, endDate),
                            },
                            {
                              label: 'Shift',
                              value: resolveExcelFilterLabel(
                                shiftOptions,
                                shiftFilter,
                              ),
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
                            { label: 'Search', value: searchQuery.trim() },
                          ],
                        })
                      }
                    />
                  </div>
                </div>
              </div>

              {/* Mobile Card View */}
              <div className="divide-y divide-slate-200 md:hidden">
                {isLoading && samples.length === 0 ? (
                  <p className="px-4 py-8 text-center text-sm text-slate-500">
                    Loading assigned quality samples...
                  </p>
                ) : filteredSamples.length > 0 ? (
                  filteredSamples.map((sample) => {
                    const status = getNormalizedQualityStatus(sample);
                    const sampleToleranceKg = resolveEntryToleranceKg(
                      sample,
                      activeToleranceKg,
                    );
                    const sampleDateTime = splitEntryDateTime(sample.EntryDate);
                    return (
                      <article key={sample.EntryID} className="space-y-3 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              aria-label={`Select sample #${sample.EntryID}`}
                              checked={selectedIdSet.has(sample.EntryID)}
                              onChange={() =>
                                toggleSampleSelection(sample.EntryID)
                              }
                              className="h-5 w-5 rounded border-slate-300"
                            />
                            <div>
                              <p className="font-mono text-xs font-semibold text-slate-900">
                                #{sample.EntryID} · {sampleDateTime.date}
                              </p>
                              <p className="font-mono text-[11px] tabular-nums text-slate-500">
                                Time: {sampleDateTime.time}
                              </p>
                              <p className="text-xs text-slate-600">
                                Shift {sample.ShiftName ?? '-'} ·{' '}
                                {sample.WorkCenterName ?? '-'}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`inline-flex shrink-0 rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${getApprovalStatusBadgeClass(
                              status,
                            )}`}
                          >
                            {status}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-[#f4f6f9]/80 p-2.5 sm:grid-cols-4">
                          <div>
                            <p className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                              Standard
                            </p>
                            <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-slate-900">
                              {formatDecimal(sample.StandardWeight)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                              Observed
                            </p>
                            <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-slate-900">
                              {formatDecimal(sample.ActualWeight)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                              Tolerance
                            </p>
                            <p className="mt-0.5 font-mono text-xs font-medium tabular-nums text-slate-700">
                              ±{formatDecimal(sampleToleranceKg)} kg
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                              Difference
                            </p>
                            <span
                              title={`Compared against ±${formatDecimal(sampleToleranceKg)} kg tolerance.`}
                              className={`mt-0.5 inline-flex rounded px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums ring-1 ring-inset ${getEntryDifferenceBadgeClass(
                                sample,
                                activeToleranceKg,
                              )}`}
                            >
                              {formatDecimal(sample.WeightDifference)}
                            </span>
                          </div>
                        </div>

                        <dl className="grid grid-cols-1 gap-1.5 text-xs text-slate-600">
                          <div className="flex justify-between gap-2">
                            <dt className="text-slate-500">Entered By</dt>
                            <dd className="text-right font-medium text-slate-800">
                              {formatEmployee(
                                sample.EnteredBy,
                                sample.EnteredByName,
                              )}
                            </dd>
                          </div>
                          <div className="flex justify-between gap-2">
                            <dt className="text-slate-500">Operation Sign</dt>
                            <dd className="text-right text-slate-800">
                              {formatEmployee(
                                sample.OperationSignBy,
                                sample.OperationSignByName,
                              )}
                            </dd>
                          </div>
                          {sample.QualityApprovalDt ? (
                            <div className="flex justify-between gap-2">
                              <dt className="text-slate-500">Reviewed At</dt>
                              <dd className="font-mono text-right text-slate-700 tabular-nums">
                                {sample.QualityApprovalDt}
                              </dd>
                            </div>
                          ) : null}
                          {sample.QualityApprovalRemark ? (
                            <div className="flex justify-between gap-2">
                              <dt className="text-slate-500">Quality Remark</dt>
                              <dd className="text-right text-slate-700">
                                {sample.QualityApprovalRemark}
                              </dd>
                            </div>
                          ) : null}
                          {sample.Remark ? (
                            <div className="flex justify-between gap-2">
                              <dt className="text-slate-500">Remark</dt>
                              <dd className="text-right text-slate-700">
                                {sample.Remark}
                              </dd>
                            </div>
                          ) : null}
                        </dl>

                        <QualityDecisionButtons
                          entry={sample}
                          remarkValue={getSampleRemark(sample)}
                          rowError={rowErrors[sample.EntryID]}
                          submittingKey={submittingKey}
                          onChangeRemark={(value) =>
                            updateSampleRemark(sample.EntryID, value)
                          }
                          onDecision={(ids, nextDecision) =>
                            void handleDecision(ids, nextDecision)
                          }
                          variant="mobile"
                        />
                      </article>
                    );
                  })
                ) : (
                  <p className="px-4 py-8 text-center text-sm text-slate-500">
                    No quality samples match the selected filter.
                  </p>
                )}
              </div>

              {/* Desktop Table View */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[1360px] border-collapse text-left text-sm">
                  <thead className="border-b border-[#dce2ea] bg-gradient-to-b from-[#f5f7fb] to-[#ecf0f6] text-[11px] font-medium uppercase tracking-wider text-slate-600">
                    <tr>
                      <th scope="col" className="w-12 px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label="Select all visible quality samples"
                          checked={isAllVisibleSelected}
                          disabled={filteredSampleIds.length === 0}
                          onChange={toggleSelectAllVisible}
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
                        Operation Sign By
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Remark
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Quality Status
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Reviewed Date
                      </th>
                      <th scope="col" className="px-4 py-3 text-right">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {isLoading && samples.length === 0 ? (
                      <tr>
                        <td
                          colSpan={15}
                          className="px-4 py-8 text-center text-sm text-slate-500"
                        >
                          Loading assigned quality samples...
                        </td>
                      </tr>
                    ) : filteredSamples.length > 0 ? (
                      filteredSamples.map((sample) => {
                        const status = getNormalizedQualityStatus(sample);
                        const sampleToleranceKg = resolveEntryToleranceKg(
                          sample,
                          activeToleranceKg,
                        );
                        const sampleDateTime = splitEntryDateTime(
                          sample.EntryDate,
                        );
                        return (
                          <tr
                            key={sample.EntryID}
                            className="transition-colors duration-150 hover:bg-[#f4f6f9]/70"
                          >
                            <td className="px-4 py-3">
                              <input
                                type="checkbox"
                                aria-label={`Select sample #${sample.EntryID}`}
                                checked={selectedIdSet.has(sample.EntryID)}
                                onChange={() =>
                                  toggleSampleSelection(sample.EntryID)
                                }
                                className="h-4 w-4 cursor-pointer rounded border-slate-300"
                              />
                            </td>
                            <td className="px-4 py-3 font-mono text-xs font-semibold tabular-nums text-slate-900">
                              #{sample.EntryID}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs tabular-nums whitespace-nowrap text-slate-700">
                              {sampleDateTime.date}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs tabular-nums whitespace-nowrap text-slate-700">
                              {sampleDateTime.time}
                            </td>
                            <td className="px-4 py-3 text-xs font-medium text-slate-700">
                              {sample.ShiftName ?? '-'}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-700">
                              {sample.WorkCenterName ?? '-'}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                              {formatDecimal(sample.StandardWeight)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                              {formatDecimal(sample.ActualWeight)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap text-slate-600">
                              ±{formatDecimal(sampleToleranceKg)} kg
                            </td>
                            <td className="px-4 py-3 text-right">
                              <span
                                title={`Compared against ±${formatDecimal(sampleToleranceKg)} kg tolerance.`}
                                className={`inline-flex min-w-18 justify-end rounded-md px-2 py-0.5 font-mono text-xs font-semibold tabular-nums ring-1 ring-inset ${getEntryDifferenceBadgeClass(
                                  sample,
                                  activeToleranceKg,
                                )}`}
                              >
                                {formatDecimal(sample.WeightDifference)}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-700">
                              {formatEmployee(
                                sample.OperationSignBy,
                                sample.OperationSignByName,
                              )}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600">
                              {sample.Remark ?? '-'}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-col items-start gap-1">
                                <span
                                  className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${getApprovalStatusBadgeClass(
                                    status,
                                  )}`}
                                >
                                  {status}
                                </span>
                                {sample.QualityApprovalRemark ? (
                                  <span className="max-w-44 text-[11px] text-slate-600">
                                    {sample.QualityApprovalRemark}
                                  </span>
                                ) : null}
                              </div>
                            </td>
                            <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-600">
                              {sample.QualityApprovalDt ?? '-'}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <QualityDecisionButtons
                                entry={sample}
                                remarkValue={getSampleRemark(sample)}
                                rowError={rowErrors[sample.EntryID]}
                                submittingKey={submittingKey}
                                onChangeRemark={(value) =>
                                  updateSampleRemark(sample.EntryID, value)
                                }
                                onDecision={(ids, nextDecision) =>
                                  void handleDecision(ids, nextDecision)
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
                          colSpan={15}
                          className="px-4 py-8 text-center text-sm text-slate-500"
                        >
                          No quality samples match the selected filter.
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
              Quality role (Role ID 5) access is required to open Quality
              Approval.
            </div>
          </section>
        )
      }
    </AppShell>
  );
}
