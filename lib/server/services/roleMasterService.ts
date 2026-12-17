import * as sql from 'mssql';
import { getConnection } from '@/lib/dbConnect';
import { ApiError } from '@/lib/server/errors';

export type RoleMasterRecord = {
  Role_ID: number;
  Role_Desc: string;
};

export type ActiveEmployeeLookupRecord = {
  EmployeeID: string;
  EmployeeName: string;
};

export type RoleAssignmentRecord = {
  RoleAuth_ID: number;
  UserID: string;
  Employee_Name: string | null;
  Role_ID: number;
  Role_Desc: string;
  CrBy: string | null;
  CrDt: Date | string | null;
};

export type AssignRoleInput = {
  roleId?: number | null;
  role?: string | null;
};

export async function lookupActiveEmployee(
  employeeId: string,
): Promise<ActiveEmployeeLookupRecord | null> {
  const pool = await getConnection();
  const result = await pool
    .request()
    .input('EmployeeID', sql.NVarChar(20), employeeId)
    .query(`
      SELECT TOP (1)
        CAST(Employee_Code AS nvarchar(20)) AS EmployeeID,
        NULLIF(LTRIM(RTRIM(Employee_Name)), N'') AS EmployeeName
      FROM [Employee_DB].[dbo].[Employee_Master]
      WHERE CAST(Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT = @EmployeeID COLLATE DATABASE_DEFAULT
        AND Status = 1
    `);

  const row = result.recordset[0] as
    | { EmployeeID: string; EmployeeName: string | null }
    | undefined;

  if (!row) {
    return null;
  }

  return {
    EmployeeID: row.EmployeeID,
    EmployeeName: row.EmployeeName ?? row.EmployeeID,
  };
}

export async function listRoleAssignments() {
  const pool = await getConnection();
  const result = await pool.request().query(`
    SELECT
      Role_Auth.RoleAuth_ID,
      Role_Auth.UserID,
      Employee_Master.Employee_Name,
      Role_Master.Role_ID,
      Role_Master.Role_Desc,
      COALESCE(Role_Auth.UpBy, Role_Auth.CrBy) AS CrBy,
      CONVERT(varchar(19), COALESCE(Role_Auth.UpDt, Role_Auth.CrDt), 120) AS CrDt
    FROM dbo.Role_Auth
    INNER JOIN dbo.Role_Master
      ON Role_Master.Role_ID = Role_Auth.Role_ID
    LEFT JOIN [Employee_DB].[dbo].[Employee_Master] AS Employee_Master
      ON CAST(Employee_Master.Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT =
        Role_Auth.UserID COLLATE DATABASE_DEFAULT
    WHERE ISNULL(Role_Auth.IsActive, 1) = 1
      AND ISNULL(Role_Master.IsActive, 1) = 1
    ORDER BY Role_Auth.UserID, Role_Master.Role_Desc

    SELECT
      Role_ID,
      Role_Desc
    FROM dbo.Role_Master
    WHERE ISNULL(IsActive, 1) = 1
    ORDER BY Role_Desc
  `);
  const recordsets = result.recordsets as [
    sql.IRecordSet<RoleAssignmentRecord>,
    sql.IRecordSet<RoleMasterRecord>,
  ];
  const roleRecords = recordsets[1] ?? [];

  return {
    assignments: recordsets[0] ?? [],
    roles: roleRecords.map((item) => item.Role_Desc),
    roleRecords,
  };
}

export async function assignRole(
  assignedBy: string,
  employeeId: string,
  roleSelection: AssignRoleInput,
) {
  const pool = await getConnection();
  const validation = await pool
    .request()
    .input('EmployeeID', sql.NVarChar(20), employeeId)
    .input('RoleID', sql.Int, roleSelection.roleId ?? null)
    .input('RoleDesc', sql.NVarChar(50), roleSelection.role ?? null)
    .query(`
      SELECT Employee_Code
      FROM [Employee_DB].[dbo].[Employee_Master]
      WHERE CAST(Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT = @EmployeeID COLLATE DATABASE_DEFAULT
        AND Status = 1

      SELECT Role_ID, Role_Desc
      FROM dbo.Role_Master
      WHERE ISNULL(IsActive, 1) = 1
        AND (
          (@RoleID IS NOT NULL AND Role_ID = @RoleID)
          OR (@RoleID IS NULL AND Role_Desc = @RoleDesc)
        )
    `);
  const validationRecordsets = validation.recordsets as [
    sql.IRecordSet<{ Employee_Code: string | number }>,
    sql.IRecordSet<RoleMasterRecord>,
  ];

  if (validationRecordsets[0].length === 0) {
    throw new ApiError(400, 'Please enter a valid active employee ID.');
  }

  const roleRecord = validationRecordsets[1][0];

  if (!roleRecord) {
    throw new ApiError(
      400,
      'Please select a valid active role from Role Master.',
    );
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
      .input('UpBy', sql.NVarChar(20), assignedBy)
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

    return result.recordset[0] as RoleAssignmentRecord | undefined;
  }

  const result = await pool
    .request()
    .input('EmployeeID', sql.NVarChar(20), employeeId)
    .input('RoleID', sql.Int, roleRecord.Role_ID)
    .input('RoleDesc', sql.NVarChar(50), roleRecord.Role_Desc)
    .input('CrBy', sql.NVarChar(20), assignedBy)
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

  return result.recordset[0] as RoleAssignmentRecord | undefined;
}

export async function updateUserRoles(
  updatedBy: string,
  employeeId: string,
  roleIds: number[],
) {
  const uniqueRoleIds = Array.from(new Set(roleIds));
  const pool = await getConnection();

  const validation = await pool
    .request()
    .input('EmployeeID', sql.NVarChar(20), employeeId)
    .query(`
      SELECT Employee_Code
      FROM [Employee_DB].[dbo].[Employee_Master]
      WHERE CAST(Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT =
          @EmployeeID COLLATE DATABASE_DEFAULT
        AND Status = 1

      SELECT Role_ID, Role_Desc
      FROM dbo.Role_Master
      WHERE ISNULL(IsActive, 1) = 1
    `);

  const recordsets = validation.recordsets as [
    sql.IRecordSet<{ Employee_Code: string | number }>,
    sql.IRecordSet<RoleMasterRecord>,
  ];

  if (recordsets[0].length === 0) {
    throw new ApiError(400, 'Please select a valid active employee.');
  }

  const activeRoles = recordsets[1] ?? [];
  const activeRoleMap = new Map(
    activeRoles.map((item) => [item.Role_ID, item.Role_Desc]),
  );

  if (uniqueRoleIds.some((roleId) => !activeRoleMap.has(roleId))) {
    throw new ApiError(
      400,
      'One or more selected roles are invalid or inactive.',
    );
  }

  const isUpdatingSelf =
    employeeId.trim().toUpperCase() === updatedBy.trim().toUpperCase();
  if (isUpdatingSelf) {
    const keepsAdminRole = uniqueRoleIds.some(
      (roleId) =>
        activeRoleMap.get(roleId)?.trim().toLowerCase() === 'admin',
    );
    if (!keepsAdminRole) {
      throw new ApiError(400, 'You cannot remove your own Admin role.');
    }
  }

  const tx = new sql.Transaction(pool);
  await tx.begin();

  try {
    const existingResult = await new sql.Request(tx)
      .input('EmployeeID', sql.NVarChar(20), employeeId)
      .query(`
        SELECT RoleAuth_ID, Role_ID, ISNULL(IsActive, 1) AS IsActive
        FROM dbo.Role_Auth
        WHERE UserID = @EmployeeID
      `);

    const existingRows = existingResult.recordset as Array<{
      RoleAuth_ID: number;
      Role_ID: number;
      IsActive: boolean | number;
    }>;
    const existingByRoleId = new Map(
      existingRows.map((row) => [row.Role_ID, row]),
    );
    const desiredSet = new Set(uniqueRoleIds);

    for (const row of existingRows) {
      const currentlyActive = Boolean(row.IsActive);
      if (currentlyActive && !desiredSet.has(row.Role_ID)) {
        await new sql.Request(tx)
          .input('RoleAuthID', sql.Int, row.RoleAuth_ID)
          .input('UpBy', sql.NVarChar(20), updatedBy)
          .query(`
            UPDATE dbo.Role_Auth
            SET IsActive = 0,
                UpBy = @UpBy,
                UpDt = GETDATE()
            WHERE RoleAuth_ID = @RoleAuthID
          `);
      }
    }

    for (const roleId of uniqueRoleIds) {
      const existingRow = existingByRoleId.get(roleId);
      if (existingRow) {
        if (!existingRow.IsActive) {
          await new sql.Request(tx)
            .input('RoleAuthID', sql.Int, existingRow.RoleAuth_ID)
            .input('UpBy', sql.NVarChar(20), updatedBy)
            .query(`
              UPDATE dbo.Role_Auth
              SET IsActive = 1,
                  UpBy = @UpBy,
                  UpDt = GETDATE()
              WHERE RoleAuth_ID = @RoleAuthID
            `);
        }
      } else {
        await new sql.Request(tx)
          .input('EmployeeID', sql.NVarChar(20), employeeId)
          .input('RoleID', sql.Int, roleId)
          .input('CrBy', sql.NVarChar(20), updatedBy)
          .query(`
            INSERT INTO dbo.Role_Auth (
              UserID,
              Role_ID,
              CrBy,
              CrDt,
              IsActive
            )
            VALUES (
              @EmployeeID,
              @RoleID,
              @CrBy,
              GETDATE(),
              1
            )
          `);
      }
    }

    await tx.commit();
  } catch (error) {
    await tx.rollback().catch(() => undefined);
    throw error;
  }

  return {
    message:
      uniqueRoleIds.length === 0
        ? `All active roles removed for employee ${employeeId}.`
        : `Updated roles for employee ${employeeId}.`,
  };
}
