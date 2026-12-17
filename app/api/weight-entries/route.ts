import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/server/auth';
import { handleRouteError } from '@/lib/server/errors';
import {
  createWeightEntry,
  listWeightEntries,
} from '@/lib/server/services/weightEntryService';
import {
  optionalTrimmedString,
  parseJsonBody,
  requireIsoDate,
  requireNonNegativeDecimal,
  requirePositiveInt,
  requireTrimmedString,
} from '@/lib/server/validation';

export async function GET() {
  try {
    const auth = await requireSession();
    if (!auth.ok) {
      return auth.response;
    }

    const entries = await listWeightEntries(auth.employeeCode);
    return NextResponse.json({
      success: true,
      entries,
    });
  } catch (error) {
    return handleRouteError(
      error,
      'Weight Entry GET Error',
      'Unable to load weight entries.',
    );
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireSession();
    if (!auth.ok) {
      return auth.response;
    }

    const body = await parseJsonBody<{
      entryDate?: unknown;
      shiftId?: unknown;
      workCenterId?: unknown;
      standardWeight?: unknown;
      actualWeight?: unknown;
      qualitySignBy?: unknown;
      remark?: unknown;
    }>(req);

    const entryDate = requireIsoDate(body.entryDate, 'Entry Date');
    const shiftId = requirePositiveInt(body.shiftId, 'Shift ID');
    const workCenterId = requirePositiveInt(
      body.workCenterId,
      'Work Center ID',
    );
    const standardWeight = requireNonNegativeDecimal(
      body.standardWeight,
      'Standard Weight',
    );
    const actualWeight = requireNonNegativeDecimal(
      body.actualWeight,
      'Actual Weight',
    );
    const qualitySignBy = requireTrimmedString(
      body.qualitySignBy,
      'Quality Sign By',
      50,
      'Please select a quality signer.',
    );
    const remark = optionalTrimmedString(body.remark, 'Remark', 255);

    const created = await createWeightEntry(auth.employeeCode, {
      entryDate,
      shiftId,
      workCenterId,
      standardWeight,
      actualWeight,
      operationSignBy: auth.employeeCode,
      qualitySignBy,
      remark,
    });

    return NextResponse.json({
      success: true,
      message: 'Weight entry saved successfully.',
      entryId: created.entryId,
      instrumentationIntimated: created.instrumentationIntimated,
      toleranceKg: created.toleranceKg,
    });
  } catch (error) {
    return handleRouteError(
      error,
      'Weight Entry API Error',
      'Internal server error.',
    );
  }
}
