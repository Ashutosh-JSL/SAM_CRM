import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/server/auth';
import { ApiError, handleRouteError } from '@/lib/server/errors';
import {
  assignRole,
  listRoleAssignments,
  lookupActiveEmployee,
  updateUserRoles,
} from '@/lib/server/services/roleMasterService';
import {
  optionalTrimmedString,
  parseJsonBody,
  requirePositiveInt,
  requireTrimmedString,
} from '@/lib/server/validation';

export async function GET(req: Request) {
  try {
    const auth = await requireSession('Admin');
    if (!auth.ok) {
      return auth.response;
    }

    const { searchParams } = new URL(req.url);
    const lookupEmployeeId = optionalTrimmedString(
      searchParams.get('lookupEmployeeId'),
      'Employee ID',
      20,
    );

    if (lookupEmployeeId) {
      const employee = await lookupActiveEmployee(lookupEmployeeId);
      return NextResponse.json({
        success: true,
        employee,
      });
    }

    const data = await listRoleAssignments();
    return NextResponse.json({
      success: true,
      ...data,
    });
  } catch (error) {
    return handleRouteError(
      error,
      'Role Master GET Error',
      'Unable to load roles.',
    );
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireSession('Admin');
    if (!auth.ok) {
      return auth.response;
    }

    const body = await parseJsonBody<{
      employeeId?: unknown;
      roleId?: unknown;
      role?: unknown;
    }>(req);

    const employeeId = requireTrimmedString(
      body.employeeId,
      'Employee ID',
      20,
    );
    const hasRoleId =
      body.roleId !== undefined && body.roleId !== null && body.roleId !== '';
    const roleId = hasRoleId
      ? requirePositiveInt(body.roleId, 'Role')
      : null;
    const roleValue = optionalTrimmedString(body.role, 'Role', 50);

    if (!roleId && !roleValue) {
      throw new ApiError(400, 'Role is required.');
    }

    const assignment = await assignRole(auth.employeeCode, employeeId, {
      roleId,
      role: roleValue,
    });

    return NextResponse.json({
      success: true,
      message: 'Role assigned successfully.',
      assignment,
    });
  } catch (error) {
    return handleRouteError(
      error,
      'Role Master POST Error',
      'Unable to save role.',
    );
  }
}

export async function PUT(req: Request) {
  try {
    const auth = await requireSession('Admin');
    if (!auth.ok) {
      return auth.response;
    }

    const body = await parseJsonBody<{
      employeeId?: unknown;
      roleIds?: unknown;
    }>(req);

    const employeeId = requireTrimmedString(
      body.employeeId,
      'Employee ID',
      20,
    );

    if (
      !Array.isArray(body.roleIds) ||
      !body.roleIds.every((item) => Number.isInteger(item) && Number(item) > 0)
    ) {
      throw new ApiError(400, 'Selected roles must be valid role IDs.');
    }

    const roleIds = Array.from(new Set(body.roleIds as number[]));
    const result = await updateUserRoles(
      auth.employeeCode,
      employeeId,
      roleIds,
    );

    return NextResponse.json({
      success: true,
      message: result.message,
      employeeId,
      roleIds,
    });
  } catch (error) {
    return handleRouteError(
      error,
      'Role Master PUT Error',
      'Unable to update user roles.',
    );
  }
}
