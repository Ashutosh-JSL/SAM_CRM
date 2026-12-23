'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import AlertBanner from '@/app/components/AlertBanner';
import AppShell from '@/app/components/AppShell';
import { HIGH_VARIANCE_THRESHOLD_KG } from '@/app/lib/weightEntries';
import { hasRole } from '@/lib/roles';
import CalibrationStrip from './_components/CalibrationStrip';
import EmployeeRegistryPanel from './_components/EmployeeRegistryPanel';
import {
  ConfirmDeactivateMasterModal,
  EditMasterModal,
} from './_components/MasterDataModals';
import SimpleRegistryPanel, {
  type SimpleRegistryItem,
} from './_components/SimpleRegistryPanel';
import type {
  DeactivateTarget,
  EditTarget,
  Employee,
  MasterDataResponse,
  MasterMutationResponse,
  MasterRegistryKey,
  PlantFunction,
  Shift,
  WorkCenter,
} from './_components/types';

type RegistryTabMeta = {
  key: MasterRegistryKey;
  index: string;
  label: string;
  sourceLabel: string;
  count: number;
};

export default function MasterDataPage() {
  const [activeRegistry, setActiveRegistry] =
    useState<MasterRegistryKey>('employee');
  const [functions, setFunctions] = useState<PlantFunction[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [workCenters, setWorkCenters] = useState<WorkCenter[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [isLoadingMasters, setIsLoadingMasters] = useState(true);

  const [toleranceKg, setToleranceKg] = useState<number>(
    HIGH_VARIANCE_THRESHOLD_KG,
  );
  const [toleranceInput, setToleranceInput] = useState<string>(
    HIGH_VARIANCE_THRESHOLD_KG.toFixed(2),
  );
  const [toleranceUpdatedBy, setToleranceUpdatedBy] = useState<string | null>(
    null,
  );
  const [toleranceUpdatedAt, setToleranceUpdatedAt] = useState<string | null>(
    null,
  );
  const [toleranceError, setToleranceError] = useState<string | undefined>(
    undefined,
  );

  const [isSavingTolerance, setIsSavingTolerance] = useState(false);
  const [savingRegistry, setSavingRegistry] =
    useState<MasterRegistryKey | null>(null);
  const [editTarget, setEditTarget] = useState<EditTarget | null>(null);
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);
  const [deactivateTarget, setDeactivateTarget] =
    useState<DeactivateTarget | null>(null);
  const [isSubmittingDeactivate, setIsSubmittingDeactivate] = useState(false);

  const [masterMessage, setMasterMessage] = useState('');
  const [masterError, setMasterError] = useState('');

  const applyMastersData = useCallback((data: MasterDataResponse) => {
    setFunctions(data.functions ?? []);
    setShifts(data.shifts ?? []);
    setWorkCenters(data.workCenters ?? []);
    setEmployees(data.employees ?? []);

    const nextTolerance =
      typeof data.toleranceKg === 'number' &&
      Number.isFinite(data.toleranceKg) &&
      data.toleranceKg > 0
        ? data.toleranceKg
        : HIGH_VARIANCE_THRESHOLD_KG;
    setToleranceKg(nextTolerance);
    setToleranceInput(nextTolerance.toFixed(2));
    setToleranceUpdatedBy(data.toleranceUpdatedBy ?? null);
    setToleranceUpdatedAt(data.toleranceUpdatedAt ?? null);
  }, []);

  const fetchMasterData = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch('/api/master-data', { signal });
    const data = (await response.json()) as MasterDataResponse;

    if (!response.ok) {
      throw new Error(data.message ?? 'Unable to load master data.');
    }

    return data;
  }, []);

  const loadMasters = useCallback(async () => {
    setIsLoadingMasters(true);
    setMasterError('');
    try {
      const data = await fetchMasterData();
      applyMastersData(data);
    } catch (error) {
      setMasterError(
        error instanceof Error ? error.message : 'Unable to load master data.',
      );
    } finally {
      setIsLoadingMasters(false);
    }
  }, [applyMastersData, fetchMasterData]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    fetchMasterData(controller.signal)
      .then((data) => {
        if (!cancelled && !controller.signal.aborted) {
          applyMastersData(data);
        }
      })
      .catch((error) => {
        if (
          cancelled ||
          controller.signal.aborted ||
          (error instanceof DOMException && error.name === 'AbortError')
        ) {
          return;
        }

        setMasterError(
          error instanceof Error ? error.message : 'Unable to load master data.',
        );
      })
      .finally(() => {
        if (!cancelled && !controller.signal.aborted) {
          setIsLoadingMasters(false);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [applyMastersData, fetchMasterData]);

  const registryTabs: RegistryTabMeta[] = useMemo(
    () => [
      {
        key: 'employee',
        index: '01',
        label: 'Employees',
        sourceLabel: 'Darwin Sync',
        count: employees.length,
      },
      {
        key: 'function',
        index: '02',
        label: 'Functions',
        sourceLabel: 'Function Master',
        count: functions.length,
      },
      {
        key: 'shift',
        index: '03',
        label: 'Shifts',
        sourceLabel: 'Shift Schedule',
        count: shifts.length,
      },
      {
        key: 'work-center',
        index: '04',
        label: 'Work Centers',
        sourceLabel: 'Line & Mill',
        count: workCenters.length,
      },
    ],
    [employees.length, functions.length, shifts.length, workCenters.length],
  );

  const functionItems: SimpleRegistryItem[] = useMemo(
    () =>
      functions.map((fn) => ({
        id: fn.FunctionID,
        name: fn.FunctionName ?? `Function #${fn.FunctionID}`,
        assignedCount: fn.AssignedCount ?? 0,
        updatedBy: fn.UpdatedBy ?? null,
        updatedAt: fn.UpdatedAt ?? null,
      })),
    [functions],
  );

  const shiftItems: SimpleRegistryItem[] = useMemo(
    () =>
      shifts.map((shift) => ({
        id: shift.ShiftID,
        name: shift.ShiftName ?? `Shift #${shift.ShiftID}`,
      })),
    [shifts],
  );

  const workCenterItems: SimpleRegistryItem[] = useMemo(
    () =>
      workCenters.map((wc) => ({
        id: wc.WorkCenterID,
        name: wc.WorkCenterName ?? `Work Center #${wc.WorkCenterID}`,
      })),
    [workCenters],
  );

  const validateToleranceInput = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) {
      return 'Tolerance limit is required.';
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 10000) {
      return 'Tolerance must be greater than 0 and at most 10,000 kg.';
    }
    return undefined;
  };

  const handleSaveTolerance = async (isAdmin: boolean) => {
    if (!isAdmin) {
      return;
    }

    setMasterError('');
    setMasterMessage('');
    const nextError = validateToleranceInput(toleranceInput);
    setToleranceError(nextError);

    if (nextError) {
      document.getElementById('master-tolerance-kg')?.focus();
      return;
    }

    setIsSavingTolerance(true);
    try {
      const response = await fetch('/api/master-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'tolerance',
          toleranceKg: Number(toleranceInput.trim()),
        }),
      });
      const data = (await response.json()) as MasterMutationResponse;

      if (!response.ok) {
        setMasterError(
          data.message ?? 'Unable to update weight tolerance limit.',
        );
        return;
      }

      await loadMasters();
      setToleranceError(undefined);
      setMasterMessage(
        data.message ?? 'Weight tolerance limit updated successfully.',
      );
    } catch {
      setMasterError('Could not reach the master data service.');
    } finally {
      setIsSavingTolerance(false);
    }
  };

  const handleCreateSimpleMaster = async (
    type: 'function' | 'shift' | 'work-center',
    name: string,
  ): Promise<boolean> => {
    setMasterError('');
    setMasterMessage('');
    setSavingRegistry(type);

    try {
      const response = await fetch('/api/master-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, name }),
      });
      const data = (await response.json()) as MasterMutationResponse;

      if (!response.ok) {
        setMasterError(data.message ?? 'Unable to save master data.');
        return false;
      }

      await loadMasters();
      setMasterMessage(data.message ?? 'Master data saved successfully.');
      return true;
    } catch {
      setMasterError('Could not reach the master data service.');
      return false;
    } finally {
      setSavingRegistry(null);
    }
  };

  const handleCreateEmployee = async (payload: {
    employeeId: string;
    name: string;
    role: string;
  }): Promise<boolean> => {
    setMasterError('');
    setMasterMessage('');
    setSavingRegistry('employee');

    try {
      const response = await fetch('/api/master-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'employee',
          employeeId: payload.employeeId,
          name: payload.name,
          role: payload.role,
        }),
      });
      const data = (await response.json()) as MasterMutationResponse;

      if (!response.ok) {
        setMasterError(data.message ?? 'Unable to save employee.');
        return false;
      }

      await loadMasters();
      setMasterMessage(data.message ?? 'Employee saved successfully.');
      return true;
    } catch {
      setMasterError('Could not reach the master data service.');
      return false;
    } finally {
      setSavingRegistry(null);
    }
  };

  const handleSaveEdit = async (nextValue: string) => {
    if (!editTarget) {
      return;
    }

    setMasterError('');
    setMasterMessage('');
    setIsSubmittingEdit(true);

    try {
      const bodyPayload =
        editTarget.type === 'employee'
          ? {
              type: editTarget.type,
              id: editTarget.id,
              role: nextValue,
            }
          : {
              type: editTarget.type,
              id: editTarget.id,
              name: nextValue,
            };

      const response = await fetch('/api/master-data', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });
      const data = (await response.json()) as MasterMutationResponse;

      if (!response.ok) {
        setMasterError(data.message ?? 'Unable to update master record.');
        return;
      }

      setEditTarget(null);
      await loadMasters();
      setMasterMessage(data.message ?? 'Master record updated successfully.');
    } catch {
      setMasterError('Could not reach the master data service.');
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  const handleConfirmDeactivate = async () => {
    if (!deactivateTarget) {
      return;
    }

    setMasterError('');
    setMasterMessage('');
    setIsSubmittingDeactivate(true);

    try {
      const response = await fetch(
        `/api/master-data?type=${encodeURIComponent(deactivateTarget.type)}&id=${encodeURIComponent(String(deactivateTarget.id))}`,
        { method: 'DELETE' },
      );
      const data = (await response.json()) as MasterMutationResponse;

      if (!response.ok) {
        setMasterError(data.message ?? 'Unable to deactivate master record.');
        return;
      }

      setDeactivateTarget(null);
      await loadMasters();
      setMasterMessage(
        data.message ?? 'Master record deactivated successfully.',
      );
    } catch {
      setMasterError('Could not reach the master data service.');
    } finally {
      setIsSubmittingDeactivate(false);
    }
  };

  const handleTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') {
      return;
    }
    event.preventDefault();
    const delta = event.key === 'ArrowRight' ? 1 : -1;
    const nextIndex =
      (currentIndex + delta + registryTabs.length) % registryTabs.length;
    const nextTab = registryTabs[nextIndex];
    setActiveRegistry(nextTab.key);
    document.getElementById(`master-tab-${nextTab.key}`)?.focus();
  };

  return (
    <AppShell pageTitle="Master Data">
      {(user) => {
        const isAdmin = hasRole(user.roles, 'Admin');

        return (
          <MotionConfig reducedMotion="user">
            <div className="master-ledger-surface min-h-[calc(100vh-4rem)] w-full px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
              <div className="mx-auto w-full max-w-[1440px]">
                {/* Asymmetric Editorial Masthead + Calibration Gate */}
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, ease: 'easeOut' }}
                  className="mb-6 grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(390px,0.9fr)] xl:items-stretch"
                >
                  <header className="flex flex-col justify-between rounded-2xl border border-[var(--ml-rule)] bg-gradient-to-br from-white via-white to-[#f5f8fc] p-5 shadow-xs sm:p-7">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="master-mono inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#1e3a5f]">
                          <span
                            className="h-2 w-2 rounded-xs bg-[var(--ml-amber)]"
                            aria-hidden="true"
                          />
                          Plant Reference Architecture
                        </span>
                        <span className="master-mono rounded-md border border-[var(--ml-rule)] bg-[var(--ml-paper)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ml-ink-muted)]">
                          {isLoadingMasters
                            ? 'Syncing Ledgers...'
                            : `${functions.length + employees.length + shifts.length + workCenters.length} Active Records`}
                        </span>
                      </div>

                      <h2 className="master-display mt-3 text-2xl font-bold tracking-tight text-[var(--ml-ink)] sm:text-3xl">
                        Master Data Control Ledger
                      </h2>
                      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--ml-ink-muted)]">
                        Configure plant functions for reporting hierarchies,
                        register sign-off personnel directly from Darwin HRIS,
                        and maintain canonical shifts and work centers.
                      </p>
                    </div>

                    {/* 4-Registry Numbered Index Tabs */}
                    <div
                      role="tablist"
                      aria-label="Master Data Registries"
                      className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4"
                    >
                      {registryTabs.map((tab, index) => {
                        const isActive = activeRegistry === tab.key;
                        return (
                          <button
                            key={tab.key}
                            id={`master-tab-${tab.key}`}
                            role="tab"
                            type="button"
                            aria-selected={isActive}
                            aria-controls={`master-panel-${tab.key}`}
                            tabIndex={isActive ? 0 : -1}
                            onClick={() => setActiveRegistry(tab.key)}
                            onKeyDown={(event) =>
                              handleTabKeyDown(event, index)
                            }
                            className={`group relative cursor-pointer overflow-hidden rounded-xl border px-3.5 py-3 text-left transition-all duration-150 ${
                              isActive
                                ? 'border-[var(--ml-pine)] bg-gradient-to-b from-[#1e3a5f]/9 to-[#2d5a8c]/5 shadow-xs'
                                : 'border-[var(--ml-rule)] bg-gradient-to-b from-[var(--ml-paper-soft)] to-white hover:border-[var(--ml-rule-strong)] hover:from-white hover:to-[#f8fafc]'
                            }`}
                          >
                            {isActive ? (
                              <motion.span
                                layoutId="master-registry-indicator"
                                className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#1e3a5f] to-[#3b6ea5]"
                                transition={{
                                  type: 'spring',
                                  stiffness: 420,
                                  damping: 34,
                                }}
                              />
                            ) : null}
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`master-mono text-[11px] font-semibold ${
                                  isActive
                                    ? 'text-[var(--ml-amber)]'
                                    : 'text-[var(--ml-ink-muted)]'
                                }`}
                              >
                                {tab.index}
                              </span>
                              <span
                                className={`master-mono rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums ${
                                  isActive
                                    ? 'bg-gradient-to-b from-[#254773] to-[#193252] text-white'
                                    : 'bg-white text-[var(--ml-ink)] ring-1 ring-[var(--ml-rule)]'
                                }`}
                              >
                                {tab.count}
                              </span>
                            </div>
                            <p className="master-display mt-2 truncate text-sm font-semibold text-[var(--ml-ink)]">
                              {tab.label}
                            </p>
                            <p className="master-mono mt-0.5 truncate text-[10px] uppercase tracking-wider text-[var(--ml-ink-muted)]">
                              {tab.sourceLabel}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </header>

                  <CalibrationStrip
                    toleranceKg={toleranceKg}
                    toleranceInput={toleranceInput}
                    toleranceError={toleranceError}
                    toleranceUpdatedBy={toleranceUpdatedBy}
                    toleranceUpdatedAt={toleranceUpdatedAt}
                    isAdmin={isAdmin}
                    isSavingTolerance={isSavingTolerance}
                    isLoadingMasters={isLoadingMasters}
                    onToleranceChange={(nextValue) => {
                      setToleranceInput(nextValue);
                      if (toleranceError) {
                        setToleranceError(validateToleranceInput(nextValue));
                      }
                    }}
                    onToleranceBlur={() =>
                      setToleranceError(validateToleranceInput(toleranceInput))
                    }
                    onPresetSelect={(presetKg) => {
                      const nextStr = presetKg.toFixed(2);
                      setToleranceInput(nextStr);
                      setToleranceError(undefined);
                    }}
                    onSubmit={() => void handleSaveTolerance(isAdmin)}
                  />
                </motion.div>

                <AlertBanner tone="error" message={masterError} />
                <AlertBanner tone="success" message={masterMessage} />

                {/* Active Registry Workbench */}
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeRegistry}
                    id={`master-panel-${activeRegistry}`}
                    role="tabpanel"
                    aria-labelledby={`master-tab-${activeRegistry}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: 'easeOut' }}
                  >
                    {activeRegistry === 'employee' ? (
                      <EmployeeRegistryPanel
                        employees={employees}
                        isLoadingMasters={isLoadingMasters}
                        isSaving={savingRegistry === 'employee'}
                        isAdmin={isAdmin}
                        onCreateEmployee={handleCreateEmployee}
                        onRequestEdit={setEditTarget}
                        onRequestDeactivate={setDeactivateTarget}
                      />
                    ) : null}

                    {activeRegistry === 'function' ? (
                      <SimpleRegistryPanel
                        config={{
                          type: 'function',
                          indexCode: '02',
                          eyebrow: 'Function Master',
                          composerTitle: 'Add Plant Function',
                          composerDescription:
                            'Functions categorize operational units in Reporting Officer assignments across the Admin Portal.',
                          directoryTitle: 'Configured Functions',
                          directorySubtitle:
                            'Active functions available in dbo.Function_Master',
                          inputId: 'master-function-name',
                          fieldLabel: 'Function Name *',
                          placeholder: 'Hot Strip Mill',
                          submitLabel: 'Add Function',
                          searchPlaceholder: 'Filter functions...',
                          emptyMessage: 'No active functions configured yet.',
                          loadingMessage: 'Loading functions...',
                          idPrefix: 'FN',
                          maxLength: 100,
                          duplicateError: 'This function already exists.',
                          requiredLabel: 'Function name',
                          showUsageColumn: true,
                        }}
                        items={functionItems}
                        isLoadingMasters={isLoadingMasters}
                        isSaving={savingRegistry === 'function'}
                        isAdmin={isAdmin}
                        onCreate={(name) =>
                          handleCreateSimpleMaster('function', name)
                        }
                        onRequestEdit={setEditTarget}
                        onRequestDeactivate={setDeactivateTarget}
                      />
                    ) : null}

                    {activeRegistry === 'shift' ? (
                      <SimpleRegistryPanel
                        config={{
                          type: 'shift',
                          indexCode: '03',
                          eyebrow: 'Shift Schedule',
                          composerTitle: 'Add Shift Code',
                          composerDescription:
                            'Register shift identifiers used by operators when logging coil and weight accountability records.',
                          directoryTitle: 'Active Shifts',
                          directorySubtitle:
                            'Configured shift codes available in Weight Entries',
                          inputId: 'master-shift-name',
                          fieldLabel: 'Shift Name *',
                          placeholder: 'A',
                          submitLabel: 'Add Shift',
                          searchPlaceholder: 'Filter shifts...',
                          emptyMessage: 'No active shifts found.',
                          loadingMessage: 'Loading shifts...',
                          idPrefix: 'SH',
                          maxLength: 10,
                          duplicateError: 'This shift already exists.',
                          requiredLabel: 'Shift name',
                        }}
                        items={shiftItems}
                        isLoadingMasters={isLoadingMasters}
                        isSaving={savingRegistry === 'shift'}
                        isAdmin={isAdmin}
                        onCreate={(name) =>
                          handleCreateSimpleMaster('shift', name)
                        }
                        onRequestEdit={setEditTarget}
                        onRequestDeactivate={setDeactivateTarget}
                      />
                    ) : null}

                    {activeRegistry === 'work-center' ? (
                      <SimpleRegistryPanel
                        config={{
                          type: 'work-center',
                          indexCode: '04',
                          eyebrow: 'Line & Mill Centers',
                          composerTitle: 'Add Work Center',
                          composerDescription:
                            'Define active mills, slitting lines, and weighing stations selectable in production entries.',
                          directoryTitle: 'Work Centers',
                          directorySubtitle:
                            'Active production work centers in dbo.WorkCenters',
                          inputId: 'master-work-center-name',
                          fieldLabel: 'Work Center Name *',
                          placeholder: 'Mill 1',
                          submitLabel: 'Add Work Center',
                          searchPlaceholder: 'Filter work centers...',
                          emptyMessage: 'No active work centers found.',
                          loadingMessage: 'Loading work centers...',
                          idPrefix: 'WC',
                          maxLength: 100,
                          duplicateError: 'This work center already exists.',
                          requiredLabel: 'Work center name',
                        }}
                        items={workCenterItems}
                        isLoadingMasters={isLoadingMasters}
                        isSaving={savingRegistry === 'work-center'}
                        isAdmin={isAdmin}
                        onCreate={(name) =>
                          handleCreateSimpleMaster('work-center', name)
                        }
                        onRequestEdit={setEditTarget}
                        onRequestDeactivate={setDeactivateTarget}
                      />
                    ) : null}
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            {editTarget ? (
              <EditMasterModal
                key={`${editTarget.type}-${editTarget.id}`}
                target={editTarget}
                isSubmitting={isSubmittingEdit}
                onCancel={() => {
                  if (!isSubmittingEdit) {
                    setEditTarget(null);
                  }
                }}
                onSubmit={handleSaveEdit}
              />
            ) : null}

            <ConfirmDeactivateMasterModal
              target={deactivateTarget}
              isSubmitting={isSubmittingDeactivate}
              onCancel={() => {
                if (!isSubmittingDeactivate) {
                  setDeactivateTarget(null);
                }
              }}
              onConfirm={handleConfirmDeactivate}
            />
          </MotionConfig>
        );
      }}
    </AppShell>
  );
}
