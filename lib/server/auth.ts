import { NextResponse } from 'next/server';
import { getServerSession, type Session } from 'next-auth';
import * as sql from 'mssql';
import { authOptions } from '@/app/api/auth/[...nextauth]/options';
import { getConnection } from '@/lib/dbConnect';
import {
  hasInstrumentationRole,
  hasQualityRole,
  hasRole,
  type MasterRole,
} from '@/lib/roles';

type AuthSuccess = {
  ok: true;
  employeeCode: string;
  roles: string[];
  roleIds: number[];
  session: Session;
};

type AuthFailure = {
  ok: false;
  response: NextResponse;
};

export type AuthResult = AuthSuccess | AuthFailure;

export async function requireSession(requiredRole?: MasterRole): Promise<AuthResult> {
  const session = await getServerSession(authOptions);
  const employeeCode = session?.user.employeeCode || session?.user.id;

  if (!employeeCode || !session) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, message: 'Please sign in again.' },
        { status: 401 },
      ),
    };
  }

  const roles = session.user.roles ?? [];
  const roleIds = session.user.roleIds ?? [];

  if (requiredRole && !hasRole(roles, requiredRole)) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, message: `${requiredRole} access is required.` },
        { status: 403 },
      ),
    };
  }

  return {
    ok: true,
    employeeCode,
    roles,
    roleIds,
    session,
  };
}

async function requireRolePredicate(
  predicate: (roles: string[], roleIds: number[]) => boolean,
  forbiddenMessage: string,
): Promise<AuthResult> {
  const auth = await requireSession();
  if (!auth.ok) {
    return auth;
  }

  if (!predicate(auth.roles, auth.roleIds)) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          success: false,
          message: forbiddenMessage,
        },
        { status: 403 },
      ),
    };
  }

  return auth;
}

export function requireQualitySession(): Promise<AuthResult> {
  return requireRolePredicate(
    hasQualityRole,
    'Quality role (Role ID 5) access is required.',
  );
}

export function requireInstrumentationSession(): Promise<AuthResult> {
  return requireRolePredicate(
    hasInstrumentationRole,
    'Instrumentation role (Role ID 6) access is required.',
  );
}

export async function hasActiveReportingTeamAssignment(
  employeeCode: string,
): Promise<boolean> {
  const pool = await getConnection();
  const result = await pool
    .request()
    .input('EmployeeCode', sql.NVarChar(20), employeeCode)
    .query(`
      SELECT TOP (1) 1 AS HasAccess
      FROM dbo.Reporting_Team_Master
      WHERE EmployeeCode COLLATE DATABASE_DEFAULT =
          @EmployeeCode COLLATE DATABASE_DEFAULT
        AND ISNULL(IsActive, 1) = 1
        AND NULLIF(LTRIM(RTRIM(ReportingOfficer)), '') IS NOT NULL
    `);

  return result.recordset.length > 0;
}

async function hasActiveDirectReports(employeeCode: string): Promise<boolean> {
  const pool = await getConnection();
  const result = await pool
    .request()
    .input('EmployeeCode', sql.NVarChar(20), employeeCode)
    .query(`
      SELECT TOP (1) 1 AS HasAccess
      FROM dbo.Reporting_Team_Master
      WHERE ReportingOfficer COLLATE DATABASE_DEFAULT =
          @EmployeeCode COLLATE DATABASE_DEFAULT
        AND ISNULL(IsActive, 1) = 1
    `);

  return result.recordset.length > 0;
}

export async function requireWeightEntrySession(): Promise<AuthResult> {
  const auth = await requireSession();
  if (!auth.ok) {
    return auth;
  }

  const allowed = await hasActiveReportingTeamAssignment(auth.employeeCode);
  if (!allowed) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          success: false,
          message:
            'Only employees added with an active reporting assignment in the Admin Portal can access Weight Entries.',
        },
        { status: 403 },
      ),
    };
  }

  return auth;
}

export async function requireReportingOfficerSession(): Promise<AuthResult> {
  const auth = await requireSession();
  if (!auth.ok) {
    return auth;
  }

  const allowed = await hasActiveDirectReports(auth.employeeCode);
  if (!allowed) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          success: false,
          message:
            'Reporting Approval access is limited to assigned reporting officers in the Admin Portal.',
        },
        { status: 403 },
      ),
    };
  }

  return auth;
}
