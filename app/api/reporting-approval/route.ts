import { NextResponse } from 'next/server';
import { requireReportingOfficerSession } from '@/lib/server/auth';
import { ApiError, handleRouteError } from '@/lib/server/errors';
import {
  listReportingApprovalEntries,
  updateReportingApproval,
  type ApprovalStatus,
} from '@/lib/server/services/weightEntryService';
import {
  optionalTrimmedString,
  parseJsonBody,
  requirePositiveIntList,
} from '@/lib/server/validation';
import { getWeightToleranceConfig } from '@/lib/server/weightToleranceStore';

type ReportingDecision = Extract<ApprovalStatus, 'Approved' | 'Rejected'>;

function parseReportingDecision(value: unknown): ReportingDecision {
  const decision = typeof value === 'string' ? value.trim() : '';

  if (decision !== 'Approved' && decision !== 'Rejected') {
    throw new ApiError(400, 'Decision must be Approved or Rejected.');
  }

  return decision;
}

export async function GET() {
  try {
    const auth = await requireReportingOfficerSession();
    if (!auth.ok) {
      return auth.response;
    }

    const [entries, toleranceConfig] = await Promise.all([
      listReportingApprovalEntries(auth.employeeCode),
      getWeightToleranceConfig(),
    ]);

    return NextResponse.json({
      success: true,
      entries,
      toleranceKg: toleranceConfig.toleranceKg,
    });
  } catch (error) {
    return handleRouteError(
      error,
      'Reporting Approval GET Error',
      'Unable to load reporting approval entries.',
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireReportingOfficerSession();
    if (!auth.ok) {
      return auth.response;
    }

    const body = await parseJsonBody<{
      entryIds?: unknown;
      decision?: unknown;
      remark?: unknown;
    }>(request, 'Invalid reporting approval request.');

    const entryIds = requirePositiveIntList(
      body.entryIds,
      'Select at least one valid entry.',
    );
    const decision = parseReportingDecision(body.decision);
    const remark = optionalTrimmedString(body.remark, 'Reporting remark', 500);

    const result = await updateReportingApproval(auth.employeeCode, {
      entryIds,
      approvalFor: 'reporting',
      sendToRole: 'Reporting',
      reportingEmployeeCodes: [auth.employeeCode],
      reportingEmployeeName: auth.session.user.name ?? '',
      approvalStatus: decision,
      remark,
    });

    return NextResponse.json({
      success: true,
      message: result.message,
      entryIds,
      decision,
      remark,
    });
  } catch (error) {
    return handleRouteError(
      error,
      'Reporting Approval POST Error',
      'Unable to update reporting approval status.',
    );
  }
}
