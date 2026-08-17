import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import * as sql from 'mssql';
import { authOptions } from '@/app/api/auth/[...nextauth]/options';
import { getConnection } from '@/lib/dbConnect';
import { hasRole, isMasterRole, masterRoles } from '@/lib/roles';

type RoleMasterRequest = {
  employeeId?: string;
  role?: string;
};

type RoleAssignmentRecord = {
  RoleAuth_ID: number;
  UserID: string;
  Employee_Name: string | null;
  Role_ID: number;
  Role_Desc: string;
  CrBy: string | null;
  CrDt: Date | string | null;
};

const allowedRoles = [...masterRoles];

function normalizeText(value: string | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function normalizeRole(value: string | undefined) {
  const role = normalizeText(value);
  return isMasterRole(role) ? role : null;
}

async function ensureAdminSession() {
  const session = await getServerSession(authOptions);
  const employeeCode = session?.user.employeeCode || session?.user.id;

  if (!employeeCode) {
    return { employeeCode: null, responseStatus: 401 };
  }

  if (!hasRole(session.user.roles, 'Admin')) {
    return { employeeCode, responseStatus: 403 };
  }

  return { employeeCode, responseStatus: null };
}

export async function GET() {
  try {
    const sessionCheck = await ensureAdminSession();

    if (sessionCheck.responseStatus === 401) {
      return NextResponse.json(
        { success: false, message: 'Please sign in again.' },
        { status: 401 },
      );
    }

    if (sessionCheck.responseStatus === 403) {
      return NextResponse.json(
        { success: false, message: 'Admin access is required.' },
        { status: 403 },
      );
    }

    const pool = await getConnection();
    const result = await pool.request().query(`
      SELECT
        Role_Auth.RoleAuth_ID,
        Role_Auth.UserID,
        Employee_Master.Employee_Name,
        Role_Master.Role_ID,
        Role_Master.Role_Desc,
        Role_Auth.CrBy,
        CONVERT(varchar(19), Role_Auth.CrDt, 120) AS CrDt
      FROM dbo.Role_Auth
      INNER JOIN dbo.Role_Master
        ON Role_Master.Role_ID = Role_Auth.Role_ID
      LEFT JOIN [Employee_DB].[dbo].[Employee_Master] AS Employee_Master
        ON CAST(Employee_Master.Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT =
          Role_Auth.UserID COLLATE DATABASE_DEFAULT
      WHERE ISNULL(Role_Auth.IsActive, 1) = 1
        AND ISNULL(Role_Master.IsActive, 1) = 1
        AND Role_Master.Role_Desc IN (N'Admin', N'Incharge', N'Approval')
      ORDER BY Role_Auth.UserID, Role_Master.Role_Desc
    `);

    return NextResponse.json({
      success: true,
      assignments: result.recordset as RoleAssignmentRecord[],
      roles: allowedRoles,
    });
  } catch (error) {
    console.error('Role Master GET Error:', error);

    return NextResponse.json(
      { success: false, message: 'Unable to load roles.' },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  try {
    const sessionCheck = await ensureAdminSession();

    if (sessionCheck.responseStatus === 401) {
      return NextResponse.json(
        { success: false, message: 'Please sign in again.' },
        { status: 401 },
      );
    }

    if (sessionCheck.responseStatus === 403) {
      return NextResponse.json(
        { success: false, message: 'Admin access is required.' },
        { status: 403 },
      );
    }

    const employeeCode = sessionCheck.employeeCode;

    const body = (await req.json()) as RoleMasterRequest;
    const employeeId = normalizeText(body.employeeId);
    const role = normalizeRole(body.role);

    if (!employeeId) {
      return NextResponse.json(
        { success: false, message: 'Employee ID is required.' },
        { status: 400 },
      );
    }

    if (!role) {
      return NextResponse.json(
        { success: false, message: 'Please select Admin, Incharge, or Approval role.' },
        { status: 400 },
      );
    }

    const pool = await getConnection();
    const validation = await pool
      .request()
      .input('EmployeeID', sql.NVarChar(20), employeeId)
      .input('RoleDesc', sql.NVarChar(50), role)
      .query(`
        SELECT Employee_Code
        FROM [Employee_DB].[dbo].[Employee_Master]
        WHERE CAST(Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT = @EmployeeID
          AND Status = 1

        SELECT Role_ID, Role_Desc
        FROM dbo.Role_Master
        WHERE Role_Desc = @RoleDesc
          AND ISNULL(IsActive, 1) = 1
      `);
    const validationRecordsets = validation.recordsets as [
      sql.IRecordSet<{ Employee_Code: string | number }>,
      sql.IRecordSet<{ Role_ID: number; Role_Desc: string }>,
    ];

    if (validationRecordsets[0].length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: 'Please enter a valid active employee ID.',
        },
        { status: 400 },
      );
    }

    let roleRecord = validationRecordsets[1][0];

    if (!roleRecord) {
      const createdRole = await pool
        .request()
        .input('RoleDesc', sql.NVarChar(50), role)
        .input('CrBy', sql.NVarChar(20), employeeCode)
        .query(`
          INSERT INTO dbo.Role_Master (
            Role_Desc,
            CrBy,
            CrDt,
            IsActive
          )
          OUTPUT INSERTED.Role_ID, INSERTED.Role_Desc
          VALUES (
            @RoleDesc,
            @CrBy,
            GETDATE(),
            1
          )
        `);

      roleRecord = createdRole.recordset[0] as {
        Role_ID: number;
        Role_Desc: string;
      };
    }

    const existing = await pool
      .request()
      .input('EmployeeID', sql.NVarChar(20), employeeId)
      .input('RoleID', sql.Int, roleRecord.Role_ID)
      .query(`
        SELECT RoleAuth_ID, IsActive
        FROM dbo.Role_Auth
        WHERE UserID = @EmployeeID
          AND Role_ID = @RoleID
      `);

    if (existing.recordset.length > 0) {
      const result = await pool
        .request()
        .input('RoleAuthID', sql.Int, existing.recordset[0].RoleAuth_ID)
        .input('RoleDesc', sql.NVarChar(50), roleRecord.Role_Desc)
        .input('UpBy', sql.NVarChar(20), employeeCode)
        .query(`
          UPDATE dbo.Role_Auth
          SET IsActive = 1,
              UpBy = @UpBy,
              UpDt = GETDATE()
          OUTPUT
            INSERTED.RoleAuth_ID,
            INSERTED.UserID,
            NULL AS Employee_Name,
            INSERTED.Role_ID,
            @RoleDesc AS Role_Desc,
            INSERTED.CrBy,
            CONVERT(varchar(19), INSERTED.CrDt, 120) AS CrDt
          WHERE RoleAuth_ID = @RoleAuthID
        `);

      return NextResponse.json({
        success: true,
        message: 'Role assigned successfully.',
        assignment: result.recordset[0] as RoleAssignmentRecord | undefined,
      });
    }

    const result = await pool
      .request()
      .input('EmployeeID', sql.NVarChar(20), employeeId)
      .input('RoleID', sql.Int, roleRecord.Role_ID)
      .input('RoleDesc', sql.NVarChar(50), roleRecord.Role_Desc)
      .input('CrBy', sql.NVarChar(20), employeeCode)
      .query(`
        INSERT INTO dbo.Role_Auth (
          UserID,
          Role_ID,
          CrBy,
          CrDt,
          IsActive
        )
        OUTPUT
          INSERTED.RoleAuth_ID,
          INSERTED.UserID,
          NULL AS Employee_Name,
          INSERTED.Role_ID,
          @RoleDesc AS Role_Desc,
          INSERTED.CrBy,
          CONVERT(varchar(19), INSERTED.CrDt, 120) AS CrDt
        VALUES (
          @EmployeeID,
          @RoleID,
          @CrBy,
          GETDATE(),
          1
        )
      `);

    return NextResponse.json({
      success: true,
      message: 'Role assigned successfully.',
      assignment: result.recordset[0] as RoleAssignmentRecord | undefined,
    });
  } catch (error) {
    console.error('Role Master POST Error:', error);

    return NextResponse.json(
      { success: false, message: 'Unable to save role.' },
      { status: 500 },
    );
  }
}
