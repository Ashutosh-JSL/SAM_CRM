'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import AlertBanner from '@/app/components/AlertBanner';
import AppShell from '@/app/components/AppShell';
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
  validateIsoDateInput,
  validateTextLength,
  type FieldErrors,
} from '@/app/lib/formValidation';
import {
  HIGH_VARIANCE_THRESHOLD_KG,
  createEmptyWeightEntryForm,
  formatDecimal,
  isHighVarianceWeight,
  isReportingApprovalLocked,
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
};

type ApiResponse = {
  success?: boolean;
  message?: string;
  entryId?: number;
  instrumentationIntimated?: boolean;
  toleranceKg?: number;
};

function validateWeightEntryField(
  field: WeightEntryFieldName,
  form: WeightEntryForm,
): string | undefined {
  switch (field) {
    case 'entryDate':
      return validateIsoDateInput(form.entryDate, 'Entry date');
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
  const [form, setForm] = useState<WeightEntryForm>(createEmptyWeightEntryForm);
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

  const syncWorkspaceData = useCallback(async (signal?: AbortSignal) => {
    try {
      const [masterResponse, entriesResponse] = await Promise.all([
        fetch('/api/master-data', { signal }),
        fetch('/api/weight-entries', { signal }),
      ]);
      const masterData = (await masterResponse.json()) as MasterDataResponse;
      const entriesData =
        (await entriesResponse.json()) as WeightEntriesResponse;

      if (!masterResponse.ok) {
        throw new Error(masterData.message ?? 'Unable to load master data.');
      }

      if (!entriesResponse.ok) {
        throw new Error(entriesData.message ?? 'Unable to load weight entries.');
      }

      const nextEntries = entriesData.entries ?? [];
      setShifts(masterData.shifts ?? []);
      setWorkCenters(masterData.workCenters ?? []);
      setEmployees(masterData.employees ?? []);
      setQualityEmployees(masterData.qualityEmployees ?? []);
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
                !isReportingApprovalLocked(entry.ReportingApprovalStatus),
            )
            .map((entry) => entry.EntryID),
        );
        return current.filter((entryId) => selectableIds.has(entryId));
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }

      setEntryError(
        error instanceof Error ? error.message : 'Unable to load page data.',
      );
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false);
      }
    }
  }, []);

  const loadWorkspaceData = useCallback(async () => {
    setIsLoading(true);
    setEntryError('');
    await syncWorkspaceData();
  }, [syncWorkspaceData]);

  useEffect(() => {
    const controller = new AbortController();
    void syncWorkspaceData(controller.signal);
    return () => controller.abort();
  }, [syncWorkspaceData]);

  const selectedShift = useMemo(
    () => shifts.find((shift) => String(shift.ShiftID) === form.shiftId),
    [form.shiftId, shifts],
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
          (entry) => !isReportingApprovalLocked(entry.ReportingApprovalStatus),
        )
        .map((entry) => entry.EntryID),
    [entries],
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
          !isReportingApprovalLocked(entry.ReportingApprovalStatus),
      ),
    [entries, selectedEntryIdSet],
  );

  const pendingReportingApprovalCount = useMemo(
    () =>
      entries.filter((entry) => entry.ReportingApprovalStatus === 'Pending')
        .length,
    [entries],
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
          operationSignBy: defaultOperationSignBy,
        };

        const toggleEntrySelection = (entry: WeightEntryRecord) => {
          if (isReportingApprovalLocked(entry.ReportingApprovalStatus)) {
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

          const nextErrors = validateWeightEntryForm(effectiveForm);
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
                ...effectiveForm,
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
                ? `${savedBaseMessage} Note: Weight difference exceeds ±${formatDecimal(activeTolerance)} kg — instrumentation team will be intimated.`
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
              selectedWorkCenter={selectedWorkCenter}
              weightDifference={weightDifference}
              toleranceKg={toleranceKg}
              isLoading={isLoading}
              isSavingEntry={isSavingEntry}
              onFieldChange={updateField}
              onFieldBlur={handleFieldBlur}
              onSubmit={handleSubmit}
            />

            <WeightEntryGridSection
              gridEntries={entries}
              isLoading={isLoading}
              isSendingApproval={isSendingApproval}
              selectedEntryIdSet={selectedEntryIdSet}
              selectedCount={selectedReportingApprovalEntries.length}
              isAllSelected={isAllSelected}
              selectableCount={visibleEntryIds.length}
              onToggleSelectAll={toggleSelectAll}
              onToggleEntrySelection={toggleEntrySelection}
              onSendForApproval={handleSendForApproval}
            />
          </section>
        );
      }}
    </AppShell>
  );
}
