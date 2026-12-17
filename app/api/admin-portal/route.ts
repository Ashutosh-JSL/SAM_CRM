import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/server/auth';
import { handleRouteError } from '@/lib/server/errors';
import {
  deactivateReportingOfficer,
  getAdminPortalData,
  lookupDarwinEmployee,
  saveReportingOfficer,
} from '@/lib/server/services/adminPortalService';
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
      'Lookup employee code',
      20,
    );

    if (lookupEmployeeId) {
      const employee = await lookupDarwinEmployee(lookupEmployeeId);
      return NextResponse.json({ success: true, employee });
    }

    const employeeId = optionalTrimmedString(
      searchParams.get('employeeId'),
      'Employee code',
      20,
    );
    const data = await getAdminPortalData(auth.employeeCode, employeeId);

    return NextResponse.json({
      success: true,
      ...data,
    });
  } catch (error) {
    return handleRouteError(
      error,
      'Admin Portal GET Error',
      'Unable to load admin portal data.',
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
      functionId?: unknown;
      reportingEmployeeCode?: unknown;
      reportingField?: unknown;
    }>(req);

    const employeeId = requireTrimmedString(
      body.employeeId,
      'Employee code',
      20,
    );
    const functionId = requirePositiveInt(body.functionId, 'Function');
    const reportingEmployeeCode = requireTrimmedString(
      body.reportingEmployeeCode ?? body.reportingField,
      'Reporting employee code',
      20,
    );

    const result = await saveReportingOfficer(auth.employeeCode, {
      employeeId,
      functionId,
      reportingEmployeeCode,
    });

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    return handleRouteError(
      error,
      'Admin Portal POST Error',
      'Unable to save reporting field.',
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
    const employeeId = requireTrimmedString(
      searchParams.get('employeeId'),
      'Employee code',
      20,
    );

    const result = await deactivateReportingOfficer(
      auth.employeeCode,
      employeeId,
    );

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    return handleRouteError(
      error,
      'Admin Portal DELETE Error',
      'Unable to deactivate reporting assignment.',
    );
  }
}
