import { NextResponse } from 'next/server';
import {
  requireReportingOfficerSession,
  requireSession,
  requireWeightEntrySession,
} from '@/lib/server/auth';
import { ApiError, handleRouteError } from '@/lib/server/errors';
import {
  updateReportingApproval,
  type ApprovalStatus,
} from '@/lib/server/services/weightEntryService';
import {
  optionalTrimmedString,
  parseJsonBody,
  requirePositiveIntList,
} from '@/lib/server/validation';

function parseEmployeeCodes(value: unknown): string[] {
  if (!Array.isArray(value) || value.length === 0) {
    return [];
  }

  const normalized = value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean);

  return normalized.length === value.length
    ? Array.from(new Set(normalized))
    : [];
}

function parseApprovalStatus(value: unknown): ApprovalStatus {
  const status =
    typeof value === 'string' && value.trim() ? value.trim() : 'Pending';

  if (status !== 'Pending' && status !== 'Approved' && status !== 'Rejected') {
    throw new ApiError(
      400,
      'Approval status must be Pending, Approved, or Rejected.',
    );
  }

  return status;
}

export async function POST(request: Request) {
  try {
    const auth = await requireSession();
    if (!auth.ok) {
      return auth.response;
    }

    const body = await parseJsonBody<{
      entryIds?: unknown;
      approvalFor?: unknown;
      sendToRole?: unknown;
      reportingEmployeeCodes?: unknown;
      reportingEmployeeName?: unknown;
      approvalStatus?: unknown;
      remark?: unknown;
    }>(request, 'Invalid approval request.');

    const entryIds = requirePositiveIntList(
      body.entryIds,
      'Select at least one valid entry for approval.',
    );
    const approvalFor =
      optionalTrimmedString(body.approvalFor, 'Approval target', 50) ??
      'reporting';
    const sendToRole =
      optionalTrimmedString(body.sendToRole, 'Send to role', 50) ?? 'Reporting';
    const reportingEmployeeCodes = parseEmployeeCodes(
      body.reportingEmployeeCodes,
    );
    const reportingEmployeeName =
      optionalTrimmedString(
        body.reportingEmployeeName,
        'Reporting employee name',
        150,
      ) ?? '';
    const approvalStatus = parseApprovalStatus(body.approvalStatus);
    const remark = optionalTrimmedString(body.remark, 'Approval remark', 500);

    const scopedAuth =
      approvalStatus === 'Pending'
        ? await requireWeightEntrySession()
        : await requireReportingOfficerSession();
    if (!scopedAuth.ok) {
      return scopedAuth.response;
    }

    if (
      approvalFor.toLowerCase() === 'reporting' &&
      reportingEmployeeCodes.length === 0
    ) {
      throw new ApiError(
        400,
        'Reporting employee code is required for reporting approval.',
      );
    }

    const result = await updateReportingApproval(scopedAuth.employeeCode, {
      entryIds,
      approvalFor,
      sendToRole,
      reportingEmployeeCodes,
      reportingEmployeeName,
      approvalStatus,
      remark,
    });

    return NextResponse.json({
      success: true,
      message: result.message,
      entryIds,
      approvalFor,
      sendToRole,
      reportingEmployeeCodes,
      reportingEmployeeName,
      approvalStatus,
      remark,
    });
  } catch (error) {
    return handleRouteError(
      error,
      'Weight Entry Approval Error',
      'Unable to save approval status. Please confirm the approval columns exist on WeightEntries.',
    );
  }
}
