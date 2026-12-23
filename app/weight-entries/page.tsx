'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSession } from 'next-auth/react';
import AlertBanner from '@/app/components/AlertBanner';
import AppShell from '@/app/components/AppShell';
import { hasInstrumentationRole, hasQualityRole, hasRole } from '@/lib/roles';
import StatusModal, {
  type StatusModalState,
} from '@/app/components/StatusModal';
import WeightEntryFormSection, {
  type WeightEntryFieldName,
} from '@/app/components/WeightEntryFormSection';
import WeightEntryGridSection from '@/app/components/WeightEntryGridSection';
import {
  hasFieldErrors,
  validateDecimalInput,
  validateIsoDateTimeInput,
  validateTextLength,
  type FieldErrors,
} from '@/app/lib/formValidation';
import {
  HIGH_VARIANCE_THRESHOLD_KG,
  createEmptyWeightEntryForm,
  findShiftByCode,
  formatDecimal,
  getLocalDateTimeWithSeconds,
  getShiftCodeForDate,
  getShiftTimeRangeLabel,
  isHighVarianceWeight,
  isReportingApprovalLocked,
  isReportingApprovalRequired,
  type Employee,
  type Shift,
  type WeightEntryForm,
  type WeightEntryRecord,
  type WorkCenter,
} from '@/app/lib/weightEntries';

type MasterDataResponse = {
  success?: boolean;
  message?: string;
  shifts?: Shift[];
  workCenters?: WorkCenter[];
  employees?: Employee[];
  qualityEmployees?: Employee[];
  toleranceKg?: number;
};

type WeightEntriesResponse = {
  success?: boolean;
  message?: string;
  entries?: WeightEntryRecord[];
  scope?: 'own' | 'all';
};

function isOwnWeightEntry(
  entry: WeightEntryRecord,
  employeeCode: string,
): boolean {
  const normalizedUser = employeeCode.trim().toUpperCase();
  if (!normalizedUser) {
    return false;
  }
  return (
    entry.CrBy?.trim().toUpperCase() === normalizedUser ||
    entry.EnteredBy?.trim().toUpperCase() === normalizedUser
  );
}

type ApiResponse = {
  success?: boolean;
  message?: string;
  entryId?: number;
  instrumentationIntimated?: boolean;
  toleranceKg?: number;
  emailSent?: boolean;
};

function validateWeightEntryField(
  field: WeightEntryFieldName,
  form: WeightEntryForm,
): string | undefined {
  switch (field) {
    case 'entryDate':
      return validateIsoDateTimeInput(form.entryDate, 'Entry date & time');
    case 'shiftId':
      return form.shiftId.trim() ? undefined : 'Please select a shift.';
    case 'workCenterId':
      return form.workCenterId.trim()
        ? undefined
        : 'Please select a work center.';
    case 'standardWeight':
      return validateDecimalInput(form.standardWeight, 'Standard weight');
    case 'actualWeight':
      return validateDecimalInput(form.actualWeight, 'Observed weight');
    case 'qualitySignBy':
      return form.qualitySignBy.trim()
        ? undefined
        : 'Please select a quality signer.';
    case 'remark':
      return validateTextLength(form.remark, 'Remark', { maxLength: 255 });
    default:
      return undefined;
  }
}

function validateWeightEntryForm(
  form: WeightEntryForm,
): FieldErrors<WeightEntryFieldName> {
  const fields: WeightEntryFieldName[] = [
    'entryDate',
    'shiftId',
    'workCenterId',
    'standardWeight',
    'actualWeight',
    'qualitySignBy',
    'remark',
  ];

  const errors: FieldErrors<WeightEntryFieldName> = {};
  for (const field of fields) {
    const message = validateWeightEntryField(field, form);
    if (message) {
      errors[field] = message;
    }
  }
  return errors;
}

export default function WeightEntriesPage() {
  const { data: session } = useSession();
  const isInReportingTeam = Boolean(session?.user?.isInReportingTeam);
  const isAdminSession = hasRole(session?.user?.roles, 'Admin');
  const sessionEmployeeCode =
    session?.user?.employeeCode || session?.user?.id || '';
  const canAccessWeightEntries = isInReportingTeam || isAdminSession;

  const isEntryOwnedByCurrentUser = useCallback(
    (entry: WeightEntryRecord) =>
      !isAdminSession || isOwnWeightEntry(entry, sessionEmployeeCode),
    [isAdminSession, sessionEmployeeCode],
  );

  const [form, setForm] = useState<WeightEntryForm>(createEmptyWeightEntryForm);
  const [liveNow, setLiveNow] = useState<Date>(() => new Date());
  const [fieldErrors, setFieldErrors] = useState<
    FieldErrors<WeightEntryFieldName>
  >({});
  const [touchedFields, setTouchedFields] = useState<
    Partial<Record<WeightEntryFieldName, boolean>>
  >({});
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [workCenters, setWorkCenters] = useState<WorkCenter[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [qualityEmployees, setQualityEmployees] = useState<Employee[]>([]);
  const [toleranceKg, setToleranceKg] = useState<number>(
    HIGH_VARIANCE_THRESHOLD_KG,
  );
  const [entries, setEntries] = useState<WeightEntryRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingEntry, setIsSavingEntry] = useState(false);
  const [isSendingApproval, setIsSendingApproval] = useState(false);
  const [selectedEntryIds, setSelectedEntryIds] = useState<number[]>([]);
  const [entryMessage, setEntryMessage] = useState('');
  const [entryError, setEntryError] = useState('');
  const [modal, setModal] = useState<StatusModalState | null>(null);

  const applyWorkspaceData = useCallback(
    (masterData: MasterDataResponse, entriesData: WeightEntriesResponse) => {
      const nextEntries = entriesData.entries ?? [];
      setShifts(masterData.shifts ?? []);
      setWorkCenters(masterData.workCenters ?? []);
      setEmployees(masterData.employees ?? []);
      setQualityEmployees(masterData.qualityEmployees ?? []);
      const nextToleranceKg =
        typeof masterData.toleranceKg === 'number' &&
        Number.isFinite(masterData.toleranceKg) &&
        masterData.toleranceKg > 0
          ? masterData.toleranceKg
          : HIGH_VARIANCE_THRESHOLD_KG;
      if (
        typeof masterData.toleranceKg === 'number' &&
        Number.isFinite(masterData.toleranceKg) &&
        masterData.toleranceKg > 0
      ) {
        setToleranceKg(masterData.toleranceKg);
      }
      setEntries(nextEntries);
      setSelectedEntryIds((current) => {
        const selectableIds = new Set(
          nextEntries
            .filter(
              (entry) =>
                isReportingApprovalRequired(entry, nextToleranceKg) &&
                !isReportingApprovalLocked(entry.ReportingApprovalStatus) &&
                isEntryOwnedByCurrentUser(entry),
            )
            .map((entry) => entry.EntryID),
        );
        return current.filter((entryId) => selectableIds.has(entryId));
      });
    },
    [isEntryOwnedByCurrentUser],
  );

  const fetchWorkspaceData = useCallback(async (signal?: AbortSignal) => {
    const [masterResponse, entriesResponse] = await Promise.all([
      fetch('/api/master-data', { signal }),
      fetch('/api/weight-entries', { signal }),
    ]);
    const masterData = (await masterResponse.json()) as MasterDataResponse;
    const entriesData = (await entriesResponse.json()) as WeightEntriesResponse;

    if (!masterResponse.ok) {
      throw new Error(masterData.message ?? 'Unable to load master data.');
    }

    if (!entriesResponse.ok) {
      throw new Error(entriesData.message ?? 'Unable to load weight entries.');
    }

    return { masterData, entriesData };
  }, []);

  const loadWorkspaceData = useCallback(async () => {
    setIsLoading(true);
    setEntryError('');
    try {
      const { masterData, entriesData } = await fetchWorkspaceData();
      applyWorkspaceData(masterData, entriesData);
    } catch (error) {
      setEntryError(
        error instanceof Error ? error.message : 'Unable to load page data.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [applyWorkspaceData, fetchWorkspaceData]);

  useEffect(() => {
    if (!canAccessWeightEntries) {
      return;
    }

    let cancelled = false;
    const controller = new AbortController();

    fetchWorkspaceData(controller.signal)
      .then(({ masterData, entriesData }) => {
        if (!cancelled && !controller.signal.aborted) {
          applyWorkspaceData(masterData, entriesData);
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

        setEntryError(
          error instanceof Error ? error.message : 'Unable to load page data.',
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
  }, [applyWorkspaceData, canAccessWeightEntries, fetchWorkspaceData]);

  useEffect(() => {
    const INTERVAL_MS = 5000;
    let timeoutId: number | undefined;

    const scheduleNextTick = () => {
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }
      const delay = INTERVAL_MS - (Date.now() % INTERVAL_MS);
      timeoutId = window.setTimeout(() => {
        setLiveNow(new Date());
        scheduleNextTick();
      }, delay);
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        setLiveNow(new Date());
        scheduleNextTick();
      }
    };

    scheduleNextTick();
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    return () => {
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, []);

  const autoShiftCode = useMemo(() => getShiftCodeForDate(liveNow), [liveNow]);
  const autoShiftRangeLabel = useMemo(
    () => getShiftTimeRangeLabel(autoShiftCode),
    [autoShiftCode],
  );
  const autoSelectedShift = useMemo(
    () => findShiftByCode(shifts, autoShiftCode),
    [autoShiftCode, shifts],
  );
  const effectiveShiftId = autoSelectedShift
    ? String(autoSelectedShift.ShiftID)
    : form.shiftId;
  const liveDateTime = useMemo(
    () => getLocalDateTimeWithSeconds(liveNow),
    [liveNow],
  );

  const selectedShift = useMemo(
    () =>
      autoSelectedShift ??
      shifts.find((shift) => String(shift.ShiftID) === form.shiftId),
    [autoSelectedShift, form.shiftId, shifts],
  );

  const selectedWorkCenter = useMemo(
    () =>
      workCenters.find(
        (workCenter) => String(workCenter.WorkCenterID) === form.workCenterId,
      ),
    [form.workCenterId, workCenters],
  );

  const weightDifference = useMemo(() => {
    if (!form.standardWeight || !form.actualWeight) {
      return '';
    }

    const standard = Number(form.standardWeight);
    const actual = Number(form.actualWeight);

    if (!Number.isFinite(standard) || !Number.isFinite(actual)) {
      return '';
    }

    return (standard - actual).toFixed(2);
  }, [form.actualWeight, form.standardWeight]);

  const visibleEntryIds = useMemo(
    () =>
      entries
        .filter(
          (entry) =>
            isReportingApprovalRequired(entry, toleranceKg) &&
            !isReportingApprovalLocked(entry.ReportingApprovalStatus) &&
            isEntryOwnedByCurrentUser(entry),
        )
        .map((entry) => entry.EntryID),
    [entries, isEntryOwnedByCurrentUser, toleranceKg],
  );

  const selectedEntryIdSet = useMemo(
    () => new Set(selectedEntryIds),
    [selectedEntryIds],
  );

  const isAllSelected =
    visibleEntryIds.length > 0 &&
    visibleEntryIds.every((entryId) => selectedEntryIdSet.has(entryId));

  const selectedReportingApprovalEntries = useMemo(
    () =>
      entries.filter(
        (entry) =>
          selectedEntryIdSet.has(entry.EntryID) &&
          isReportingApprovalRequired(entry, toleranceKg) &&
          !isReportingApprovalLocked(entry.ReportingApprovalStatus) &&
          isEntryOwnedByCurrentUser(entry),
      ),
    [entries, isEntryOwnedByCurrentUser, selectedEntryIdSet, toleranceKg],
  );

  const pendingReportingApprovalCount = useMemo(
    () =>
      entries.filter(
        (entry) =>
          isReportingApprovalRequired(entry, toleranceKg) &&
          entry.ReportingApprovalStatus === 'Pending',
      ).length,
    [entries, toleranceKg],
  );

  const updateField =
    (field: WeightEntryFieldName) =>
    (
      event: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) => {
      const value = event.target.value;
      const nextForm = { ...form, [field]: value };
      setForm(nextForm);

      if (touchedFields[field] || fieldErrors[field]) {
        setFieldErrors((current) => ({
          ...current,
          [field]: validateWeightEntryField(field, nextForm),
        }));
      }
    };

  const handleFieldBlur = (field: WeightEntryFieldName) => {
    setTouchedFields((current) => ({ ...current, [field]: true }));
    setFieldErrors((current) => ({
      ...current,
      [field]: validateWeightEntryField(field, form),
    }));
  };

  const closeModal = useCallback(() => setModal(null), []);

  return (
    <AppShell pageTitle="Weight Entries">
      {(user) => {
        const isUserInReportingTeam = Boolean(user.isInReportingTeam);
        const isUserAdmin = hasRole(user.roles, 'Admin');
        const isAdminReadOnly = isUserAdmin && !isUserInReportingTeam;

        if (!isUserInReportingTeam && !isUserAdmin) {
          const fallbackLinks = [
            ...(user.isReportingOfficer
              ? [{ href: '/reporting-approval', label: 'Reporting Approval' }]
              : []),
            ...(hasQualityRole(user.roles, user.roleIds)
              ? [{ href: '/quality', label: 'Quality Approval' }]
              : []),
            ...(hasInstrumentationRole(user.roles, user.roleIds)
              ? [{ href: '/instrumentation', label: 'Instrumentation' }]
              : []),
            { href: '/master-data', label: 'Master Data' },
          ];

          return (
            <section className="w-full px-4 py-6 sm:px-6 lg:px-8">
              <div
                role="alert"
                className="rounded-xl border border-amber-200 bg-amber-50 px-5 py-5 text-sm text-amber-950"
              >
                <p className="font-semibold">
                  Weight Entries access is not enabled for your account.
                </p>
                <p className="mt-1 text-xs leading-5 text-amber-900">
                  Only employees added with an active reporting officer in the
                  Admin Portal can create weight entries.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {fallbackLinks.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="inline-flex h-9 items-center rounded-lg border border-amber-300 bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:border-[#1e3a5f] hover:text-[#1e3a5f]"
                    >
                      Go to {item.label}
                    </Link>
                  ))}
                </div>
              </div>
            </section>
          );
        }

        const currentEmployeeCode = user.employeeCode || user.userId || '';
        const matchedOperationEmployee = employees.find(
          (employee) =>
            employee.EmployeeID.trim().toUpperCase() ===
            currentEmployeeCode.trim().toUpperCase(),
        );
        const defaultOperationSignBy =
          matchedOperationEmployee?.EmployeeID ?? currentEmployeeCode;
        const effectiveForm: WeightEntryForm = {
          ...form,
          entryDate: liveDateTime,
          shiftId: effectiveShiftId,
          operationSignBy: defaultOperationSignBy,
        };

        const toggleEntrySelection = (entry: WeightEntryRecord) => {
          if (
            !isReportingApprovalRequired(entry, toleranceKg) ||
            isReportingApprovalLocked(entry.ReportingApprovalStatus) ||
            !isEntryOwnedByCurrentUser(entry)
          ) {
            return;
          }

          setSelectedEntryIds((current) =>
            current.includes(entry.EntryID)
              ? current.filter(
                  (selectedEntryId) => selectedEntryId !== entry.EntryID,
                )
              : [...current, entry.EntryID],
          );
        };

        const toggleSelectAll = () => {
          setSelectedEntryIds((current) => {
            if (isAllSelected) {
              return current.filter(
                (selectedEntryId) => !visibleEntryIds.includes(selectedEntryId),
              );
            }

            return Array.from(new Set([...current, ...visibleEntryIds]));
          });
        };

        const toggleSelectVisible = (
          entryIds: number[],
          shouldSelect: boolean,
        ) => {
          if (entryIds.length === 0) {
            return;
          }
          const targetIdSet = new Set(entryIds);
          setSelectedEntryIds((current) => {
            if (!shouldSelect) {
              return current.filter((entryId) => !targetIdSet.has(entryId));
            }
            return Array.from(new Set([...current, ...entryIds]));
          });
        };

        const handleSendForApproval = async () => {
          if (selectedReportingApprovalEntries.length === 0) {
            setEntryError('Select at least one entry for reporting approval.');
            setEntryMessage('');
            return;
          }

          const selectedEntries = entries.filter((entry) =>
            selectedEntryIdSet.has(entry.EntryID),
          );
          const submittedEntries = selectedEntries.filter((entry) =>
            isReportingApprovalLocked(entry.ReportingApprovalStatus),
          );

          if (submittedEntries.length > 0) {
            setEntryError(
              'Rows already pending, approved, or rejected cannot be sent for approval again.',
            );
            setEntryMessage('');
            setSelectedEntryIds((current) =>
              current.filter((entryId) =>
                entries.some(
                  (entry) =>
                    entry.EntryID === entryId &&
                    !isReportingApprovalLocked(entry.ReportingApprovalStatus),
                ),
              ),
            );
            return;
          }

          const withinToleranceEntries = selectedEntries.filter(
            (entry) => !isReportingApprovalRequired(entry, toleranceKg),
          );

          if (withinToleranceEntries.length > 0) {
            setEntryError(
              `Reporting approval is not required for entries within the ±${formatDecimal(toleranceKg)} kg tolerance limit.`,
            );
            setEntryMessage('');
            return;
          }

          const entriesWithoutReporting = selectedEntries.filter(
            (entry) => !entry.ReportingEmployeeCode,
          );

          if (entriesWithoutReporting.length > 0) {
            setEntryError(
              'Reporting employee code is missing for one or more selected entries.',
            );
            setEntryMessage('');
            return;
          }

          const reportingEmployeeCodes = Array.from(
            new Set(
              selectedEntries
                .map((entry) => entry.ReportingEmployeeCode?.trim())
                .filter((code): code is string => Boolean(code)),
            ),
          );
          const reportingEmployeeName =
            reportingEmployeeCodes.length === 1
              ? (selectedEntries.find(
                  (entry) =>
                    entry.ReportingEmployeeCode === reportingEmployeeCodes[0],
                )?.ReportingName ?? '')
              : '';

          setEntryError('');
          setEntryMessage('');
          setIsSendingApproval(true);

          try {
            const response = await fetch('/api/weight-entries/approval', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                entryIds: selectedEntries.map((entry) => entry.EntryID),
                approvalFor: 'reporting',
                sendToRole: 'Reporting',
                reportingEmployeeCodes,
                reportingEmployeeName,
              }),
            });

            const data = (await response.json()) as ApiResponse;

            if (!response.ok) {
              setEntryError(
                data.message ?? 'Unable to send entries for reporting approval.',
              );
              return;
            }

            setEntries((current) =>
              current.map((entry) =>
                selectedEntryIdSet.has(entry.EntryID)
                  ? { ...entry, ReportingApprovalStatus: 'Pending' }
                  : entry,
              ),
            );
            const successMessage =
              data.message ??
              `${selectedEntries.length} selected entr${
                selectedEntries.length === 1 ? 'y' : 'ies'
              } sent for reporting approval.`;

            setEntryMessage('');
            setModal({
              title: 'Approval Request Sent',
              message: successMessage,
              tone: 'success',
            });
            setSelectedEntryIds([]);
            await loadWorkspaceData();
          } catch {
            setEntryError(
              'Could not reach the approval service. Please try again.',
            );
          } finally {
            setIsSendingApproval(false);
          }
        };

        const handleSubmit = async (
          event: React.FormEvent<HTMLFormElement>,
        ) => {
          event.preventDefault();
          const formElement = event.currentTarget;
          setEntryError('');
          setEntryMessage('');

          const submitNow = new Date();
          const submitShift = findShiftByCode(
            shifts,
            getShiftCodeForDate(submitNow),
          );
          const submitForm: WeightEntryForm = {
            ...effectiveForm,
            entryDate: getLocalDateTimeWithSeconds(submitNow),
            shiftId: submitShift
              ? String(submitShift.ShiftID)
              : effectiveForm.shiftId,
          };
          setLiveNow(submitNow);

          const nextErrors = validateWeightEntryForm(submitForm);
          setFieldErrors(nextErrors);
          setTouchedFields({
            entryDate: true,
            shiftId: true,
            workCenterId: true,
            standardWeight: true,
            actualWeight: true,
            qualitySignBy: true,
            remark: true,
          });

          if (hasFieldErrors(nextErrors)) {
            setEntryError('Please fix the highlighted fields before saving.');
            window.requestAnimationFrame(() => {
              const firstInvalid = formElement.querySelector<HTMLElement>(
                '[aria-invalid="true"]',
              );
              firstInvalid?.focus();
            });
            return;
          }

          setIsSavingEntry(true);

          try {
            const response = await fetch('/api/weight-entries', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                ...submitForm,
              }),
            });

            const data = (await response.json()) as ApiResponse;

            if (!response.ok) {
              setEntryError(data.message ?? 'Unable to save the weight entry.');
              return;
            }

            const activeTolerance =
              typeof data.toleranceKg === 'number' &&
              Number.isFinite(data.toleranceKg) &&
              data.toleranceKg > 0
                ? data.toleranceKg
                : toleranceKg;
            const hadHighVariance =
              data.instrumentationIntimated ??
              isHighVarianceWeight(weightDifference, activeTolerance);
            const savedBaseMessage = data.entryId
              ? `Weight entry #${data.entryId} saved successfully.`
              : (data.message ?? 'Weight entry saved successfully.');
            setEntryMessage(
              hadHighVariance
                ? data.emailSent
                  ? `${savedBaseMessage} Note: Weight difference reaches ±${formatDecimal(activeTolerance)} kg — notification email sent to your reporting officer and the instrumentation team.`
                  : `${savedBaseMessage} Note: Weight difference reaches ±${formatDecimal(activeTolerance)} kg — reporting approval and instrumentation review are required (email could not be sent).`
                : savedBaseMessage,
            );
            setForm(createEmptyWeightEntryForm());
            setFieldErrors({});
            setTouchedFields({});
            await loadWorkspaceData();
          } catch {
            setEntryError(
              'Could not reach the weight entry service. Please try again.',
            );
          } finally {
            setIsSavingEntry(false);
          }
        };

        return (
          <section className="w-full px-4 py-6 sm:px-6 lg:px-8">
            <StatusModal modal={modal} onClose={closeModal} />

            <AlertBanner tone="error" message={entryError} />
            <AlertBanner tone="success" message={entryMessage} />

            {isAdminReadOnly ? (
              <div className="mb-2 flex flex-col gap-3 rounded-xl border border-[#dce2ea] bg-gradient-to-b from-white to-[#f6f8fc] px-5 py-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    All Weight Entries (Admin View)
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Showing the latest 100 entries across all users. Add your
                    account in the Admin Portal to create new weight entries.
                  </p>
                </div>
                <Link
                  href="/admin-portal"
                  className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-gradient-to-b from-white to-[#f1f5f9] px-3 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-[#1e3a5f] hover:from-[#f8fafc] hover:to-[#e8eef6] hover:text-[#1e3a5f]"
                >
                  Open Admin Portal
                </Link>
              </div>
            ) : (
              <WeightEntryFormSection
                user={user}
                form={effectiveForm}
                fieldErrors={fieldErrors}
                shifts={shifts}
                workCenters={workCenters}
                employees={employees}
                qualityEmployees={qualityEmployees}
                entriesCount={entries.length}
                pendingReportingApprovalCount={pendingReportingApprovalCount}
                selectedShift={selectedShift}
                autoShiftCode={autoShiftCode}
                autoShiftRangeLabel={autoShiftRangeLabel}
                isShiftAutoSelected={Boolean(autoSelectedShift)}
                selectedWorkCenter={selectedWorkCenter}
                weightDifference={weightDifference}
                toleranceKg={toleranceKg}
                isLoading={isLoading}
                isSavingEntry={isSavingEntry}
                onFieldChange={updateField}
                onFieldBlur={handleFieldBlur}
                onSubmit={handleSubmit}
              />
            )}

            <WeightEntryGridSection
              gridEntries={entries}
              toleranceKg={toleranceKg}
              readOnly={isAdminReadOnly}
              showAllEntries={isUserAdmin}
              canSelectEntry={isEntryOwnedByCurrentUser}
              isLoading={isLoading}
              isSendingApproval={isSendingApproval}
              selectedEntryIdSet={selectedEntryIdSet}
              selectedCount={selectedReportingApprovalEntries.length}
              isAllSelected={isAllSelected}
              selectableCount={visibleEntryIds.length}
              onToggleSelectAll={toggleSelectAll}
              onToggleSelectVisible={toggleSelectVisible}
              onToggleEntrySelection={toggleEntrySelection}
              onSendForApproval={handleSendForApproval}
            />
          </section>
        );
      }}
    </AppShell>
  );
}
