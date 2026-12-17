import { NextResponse } from 'next/server';
import { hasRole } from '@/lib/roles';
import { requireSession } from '@/lib/server/auth';
import { ApiError, handleRouteError } from '@/lib/server/errors';
import {
  deactivateMasterData,
  listMasterData,
  lookupDarwinEmployeeProfile,
  saveMasterData,
  updateMasterData,
  updateWeightTolerance,
  type MasterEntityType,
} from '@/lib/server/services/masterDataService';
import {
  optionalTrimmedString,
  parseJsonBody,
  requirePositiveDecimal,
  requirePositiveInt,
  requireTrimmedString,
} from '@/lib/server/validation';
import { MAX_WEIGHT_TOLERANCE_KG } from '@/lib/server/weightToleranceStore';

function parseMasterEntityType(raw: unknown): MasterEntityType {
  const normalized =
    typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (
    normalized === 'shift' ||
    normalized === 'work-center' ||
    normalized === 'employee' ||
    normalized === 'function'
  ) {
    return normalized;
  }

  throw new ApiError(400, 'Master data type is invalid.');
}

export async function GET(req: Request) {
  try {
    const auth = await requireSession();
    if (!auth.ok) {
      return auth.response;
    }

    const { searchParams } = new URL(req.url);
    const lookupEmployeeId = optionalTrimmedString(
      searchParams.get('lookupEmployeeId'),
      'Employee ID',
      50,
    );

    if (lookupEmployeeId) {
      const employee = await lookupDarwinEmployeeProfile(lookupEmployeeId);
      return NextResponse.json({
        success: true,
        employee,
      });
    }

    const data = await listMasterData();
    return NextResponse.json({
      success: true,
      ...data,
    });
  } catch (error) {
    return handleRouteError(
      error,
      'Master Data GET Error',
      'Unable to load master data.',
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
      type?: unknown;
      name?: unknown;
      employeeId?: unknown;
      role?: unknown;
      toleranceKg?: unknown;
    }>(req);

    const rawType = optionalTrimmedString(body.type, 'Master data type', 30);
    const type = rawType?.toLowerCase();

    if (type === 'tolerance') {
      if (!hasRole(auth.roles, 'Admin')) {
        throw new ApiError(
          403,
          'Only admins can update the weight tolerance limit.',
        );
      }

      const toleranceKg = requirePositiveDecimal(
        body.toleranceKg,
        'Weight tolerance (kg)',
        MAX_WEIGHT_TOLERANCE_KG,
      );
      const result = await updateWeightTolerance(auth.employeeCode, toleranceKg);

      return NextResponse.json({
        success: true,
        ...result,
      });
    }

    const entityType = parseMasterEntityType(type);
    const maxNameLength = entityType === 'shift' ? 10 : 100;
    const name = optionalTrimmedString(
      body.name,
      entityType === 'employee'
        ? 'Employee name'
        : entityType === 'function'
          ? 'Function name'
          : 'Name',
      maxNameLength,
    );
    const employeeId = optionalTrimmedString(
      body.employeeId,
      'Employee ID',
      50,
    );
    const role = optionalTrimmedString(body.role, 'Role', 50);

    const result = await saveMasterData(auth.employeeCode, {
      type: entityType,
      name,
      employeeId,
      role,
    });

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    return handleRouteError(
      error,
      'Master Data POST Error',
      'Unable to save master data.',
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await requireSession('Admin');
    if (!auth.ok) {
      return auth.response;
    }

    const body = await parseJsonBody<{
      type?: unknown;
      id?: unknown;
      name?: unknown;
      role?: unknown;
    }>(req);

    const entityType = parseMasterEntityType(body.type);

    if (entityType === 'employee') {
      const id = requireTrimmedString(body.id, 'Employee ID', 50);
      const role = optionalTrimmedString(body.role, 'Role', 50);
      const result = await updateMasterData(auth.employeeCode, {
        type: entityType,
        id,
        role,
      });
      return NextResponse.json({
        success: true,
        ...result,
      });
    }

    const id = requirePositiveInt(body.id, 'Record ID');
    const maxNameLength = entityType === 'shift' ? 10 : 100;
    const fieldLabel =
      entityType === 'function'
        ? 'Function name'
        : entityType === 'shift'
          ? 'Shift name'
          : 'Work center name';
    const name = requireTrimmedString(body.name, fieldLabel, maxNameLength);

    const result = await updateMasterData(auth.employeeCode, {
      type: entityType,
      id,
      name,
    });

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    return handleRouteError(
      error,
      'Master Data PATCH Error',
      'Unable to update master data record.',
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const auth = await requireSession('Admin');
    if (!auth.ok) {
      return auth.response;
    }

    const { searchParams } = new URL(req.url);
    const entityType = parseMasterEntityType(searchParams.get('type'));
    const rawId = requireTrimmedString(
      searchParams.get('id'),
      'Record ID',
      50,
    );

    const result = await deactivateMasterData(
      auth.employeeCode,
      entityType,
      rawId,
    );

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    return handleRouteError(
      error,
      'Master Data DELETE Error',
      'Unable to deactivate master data record.',
    );
  }
}
