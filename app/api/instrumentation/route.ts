import { NextResponse } from 'next/server';
import { requireInstrumentationSession } from '@/lib/server/auth';
import { handleRouteError } from '@/lib/server/errors';
import {
  listInstrumentationSamples,
  rectifyInstrumentationEntry,
} from '@/lib/server/services/weightEntryService';
import {
  parseJsonBody,
  requirePositiveIntList,
  requireTrimmedString,
} from '@/lib/server/validation';
import { getWeightToleranceConfig } from '@/lib/server/weightToleranceStore';

export async function GET() {
  try {
    const auth = await requireInstrumentationSession();
    if (!auth.ok) {
      return auth.response;
    }

    const [entries, toleranceConfig] = await Promise.all([
      listInstrumentationSamples(),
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
      'Instrumentation Samples GET Error',
      'Unable to load instrumentation entries.',
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstrumentationSession();
    if (!auth.ok) {
      return auth.response;
    }

    const body = await parseJsonBody<{
      entryIds?: unknown;
      remark?: unknown;
    }>(request, 'Invalid instrumentation rectification request.');

    const entryIds = requirePositiveIntList(
      body.entryIds,
      'Select at least one valid entry.',
    );
    const remark = requireTrimmedString(
      body.remark,
      'Instrumentation remark',
      500,
      'Please enter an instrumentation remark before marking as rectified.',
    );

    const result = await rectifyInstrumentationEntry(auth.employeeCode, {
      entryIds,
      remark,
    });

    return NextResponse.json({
      success: true,
      message: result.message,
      entryIds,
      remark,
    });
  } catch (error) {
    return handleRouteError(
      error,
      'Instrumentation Rectify POST Error',
      'Unable to mark entry as rectified.',
    );
  }
}
