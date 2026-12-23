import { NextResponse } from 'next/server';
import { hasRole } from '@/lib/roles';
import {
  hasActiveReportingTeamAssignment,
  requireSession,
  requireWeightEntrySession,
} from '@/lib/server/auth';
import { handleRouteError } from '@/lib/server/errors';
import {
  createWeightEntry,
  listAllWeightEntries,
  listWeightEntries,
} from '@/lib/server/services/weightEntryService';
import {
  optionalTrimmedString,
  parseJsonBody,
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

    const isInReportingTeam = await hasActiveReportingTeamAssignment(
      auth.employeeCode,
    );
    const isAdmin = hasRole(auth.roles, 'Admin');

    if (!isInReportingTeam && !isAdmin) {
      return NextResponse.json(
        {
          success: false,
          message:
            'Only employees added with an active reporting assignment in the Admin Portal can access Weight Entries.',
        },
        { status: 403 },
      );
    }

    const entries = isAdmin
      ? await listAllWeightEntries()
      : await listWeightEntries(auth.employeeCode);

    return NextResponse.json({
      success: true,
      entries,
      scope: isAdmin ? 'all' : 'own',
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
    const auth = await requireWeightEntrySession();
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
      emailSent: created.emailSent,
    });
  } catch (error) {
    return handleRouteError(
      error,
      'Weight Entry API Error',
      'Internal server error.',
    );
  }
}
