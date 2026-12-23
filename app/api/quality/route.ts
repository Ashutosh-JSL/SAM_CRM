import { NextResponse } from 'next/server';
import { requireQualitySession } from '@/lib/server/auth';
import { ApiError, handleRouteError } from '@/lib/server/errors';
import {
  listQualitySamples,
  updateQualityApproval,
  type QualityDecision,
} from '@/lib/server/services/weightEntryService';
import {
  optionalTrimmedString,
  parseJsonBody,
  requirePositiveIntList,
} from '@/lib/server/validation';
import { getWeightToleranceConfig } from '@/lib/server/weightToleranceStore';

function parseQualityDecision(value: unknown): QualityDecision {
  const decision = typeof value === 'string' ? value.trim() : '';

  if (decision !== 'Approved' && decision !== 'Rejected') {
    throw new ApiError(400, 'Decision must be Approved or Rejected.');
  }

  return decision;
}

export async function GET() {
  try {
    const auth = await requireQualitySession();
    if (!auth.ok) {
      return auth.response;
    }

    const [samples, toleranceConfig] = await Promise.all([
      listQualitySamples(auth.employeeCode),
      getWeightToleranceConfig(),
    ]);
    return NextResponse.json({
      success: true,
      samples,
      toleranceKg: toleranceConfig.toleranceKg,
    });
  } catch (error) {
    return handleRouteError(
      error,
      'Quality Samples GET Error',
      'Unable to load quality samples.',
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireQualitySession();
    if (!auth.ok) {
      return auth.response;
    }

    const body = await parseJsonBody<{
      entryIds?: unknown;
      decision?: unknown;
      remark?: unknown;
    }>(request, 'Invalid quality decision request.');

    const entryIds = requirePositiveIntList(
      body.entryIds,
      'Select at least one valid sample.',
    );
    const decision = parseQualityDecision(body.decision);
    const remark = optionalTrimmedString(body.remark, 'Quality remark', 500);

    const result = await updateQualityApproval(auth.employeeCode, {
      entryIds,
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
      'Quality Approval POST Error',
      'Unable to update quality approval.',
    );
  }
}
