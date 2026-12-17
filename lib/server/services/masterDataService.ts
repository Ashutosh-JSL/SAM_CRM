import * as sql from 'mssql';
import { getConnection } from '@/lib/dbConnect';
import { ApiError } from '@/lib/server/errors';
import {
  getDarwinFullNameExpression,
  getQualityRolePredicate,
} from '@/lib/server/sqlFragments';
import {
  getWeightToleranceConfig,
  saveWeightToleranceConfig,
} from '@/lib/server/weightToleranceStore';

export type ShiftRecord = {
  ShiftID: number;
  ShiftName: string | null;
};

export type WorkCenterRecord = {
  WorkCenterID: number;
  WorkCenterName: string | null;
};

export type EmployeeRecord = {
  EmployeeID: string;
  EmployeeName: string | null;
  Role: string | null;
  Designation?: string | null;
  Department?: string | null;
};

export type FunctionRecord = {
  FunctionID: number;
  FunctionName: string | null;
  AssignedCount?: number;
  UpdatedBy?: string | null;
  UpdatedAt?: string | null;
};

export type DarwinEmployeeLookup = {
  EmployeeID: string;
  EmployeeName: string | null;
  Designation: string | null;
  Department: string | null;
  Email: string | null;
  SamRoles: string[];
  SuggestedRole: string | null;
  AlreadyInMaster: boolean;
  ExistingRole: string | null;
};

export type MasterEntityType = 'shift' | 'work-center' | 'employee' | 'function';

export type SaveMasterDataInput = {
  type: MasterEntityType;
  name: string | null;
  employeeId: string | null;
  role: string | null;
};

export type UpdateMasterDataInput = {
  type: MasterEntityType;
  id: string | number;
  name?: string | null;
  role?: string | null;
};

type ColumnMetadata = {
  maxLength: number | null;
  isIdentity: boolean;
};

type TableColumnMeta = {
  columns: Map<string, ColumnMetadata>;
  has: (columnName: string) => boolean;
  maxLength: (columnName: string, fallback: number) => number;
  isIdentity: (columnName: string) => boolean;
};

const tableMetaCache = new Map<string, Promise<TableColumnMeta>>();

async function getTableColumnMeta(
  pool: sql.ConnectionPool,
  tableName: 'Function_Master' | 'Shifts' | 'WorkCenters' | 'Employees',
): Promise<TableColumnMeta> {
  const cached = tableMetaCache.get(tableName);
  if (cached) {
    return cached;
  }

  const pending = pool
    .request()
    .input('TableName', sql.NVarChar(128), tableName)
    .input('FullTableName', sql.NVarChar(256), `dbo.${tableName}`)
    .query(`
      SELECT
        c.COLUMN_NAME,
        c.CHARACTER_MAXIMUM_LENGTH,
        COLUMNPROPERTY(OBJECT_ID(@FullTableName), c.COLUMN_NAME, 'IsIdentity') AS IsIdentity
      FROM INFORMATION_SCHEMA.COLUMNS AS c
      WHERE c.TABLE_SCHEMA = 'dbo'
        AND c.TABLE_NAME = @TableName
    `)
    .then((result) => {
      const columns = new Map<string, ColumnMetadata>();
      const rows = result.recordset as Array<{
        COLUMN_NAME: string;
        CHARACTER_MAXIMUM_LENGTH: number | null;
        IsIdentity: number | null;
      }>;

      for (const row of rows) {
        columns.set(row.COLUMN_NAME.toLowerCase(), {
          maxLength: row.CHARACTER_MAXIMUM_LENGTH,
          isIdentity: row.IsIdentity === 1,
        });
      }

      return {
        columns,
        has: (columnName: string) => columns.has(columnName.toLowerCase()),
        maxLength: (columnName: string, fallback: number) => {
          const length = columns.get(columnName.toLowerCase())?.maxLength;
          return typeof length === 'number' && length > 0 ? length : fallback;
        },
        isIdentity: (columnName: string) =>
          columns.get(columnName.toLowerCase())?.isIdentity ?? false,
      };
    })
    .catch((error) => {
      tableMetaCache.delete(tableName);
      throw error;
    });

  tableMetaCache.set(tableName, pending);
  return pending;
}

function buildAuditSelect(meta: TableColumnMeta, alias: string): string {
  const hasUpBy = meta.has('upby');
  const hasCrBy = meta.has('crby');
  const hasUpDt = meta.has('updt');
  const hasCrDt = meta.has('crdt');

  const updatedByExpr =
    hasUpBy && hasCrBy
      ? `COALESCE(${alias}.UpBy, ${alias}.CrBy)`
      : hasUpBy
        ? `${alias}.UpBy`
        : hasCrBy
          ? `${alias}.CrBy`
          : 'NULL';

  const updatedAtExpr =
    hasUpDt && hasCrDt
      ? `CONVERT(varchar(19), COALESCE(${alias}.UpDt, ${alias}.CrDt), 120)`
      : hasUpDt
        ? `CONVERT(varchar(19), ${alias}.UpDt, 120)`
        : hasCrDt
          ? `CONVERT(varchar(19), ${alias}.CrDt, 120)`
          : 'NULL';

  return `${updatedByExpr} AS UpdatedBy, ${updatedAtExpr} AS UpdatedAt`;
}

function buildUpdateAuditClause(meta: TableColumnMeta, paramName = 'UserID'): string {
  const clauses: string[] = [];
  if (meta.has('upby')) {
    clauses.push(`UpBy = @${paramName}`);
  }
  if (meta.has('updt')) {
    clauses.push('UpDt = GETDATE()');
  }
  return clauses.join(', ');
}

export async function listMasterData() {
  const pool = await getConnection();
  const functionMeta = await getTableColumnMeta(pool, 'Function_Master');
  const functionAuditSelect = buildAuditSelect(functionMeta, 'Functions');
  const functionActiveFilter = functionMeta.has('isactive')
    ? 'WHERE ISNULL(Functions.IsActive, 1) = 1'
    : '';

  const [result, toleranceConfig] = await Promise.all([
    pool.request().query(`
    SELECT ShiftID, ShiftName
    FROM dbo.Shifts
    WHERE ISNULL(IsActive, 1) = 1
    ORDER BY ShiftName

    SELECT WorkCenterID, WorkCenterName
    FROM dbo.WorkCenters
    WHERE ISNULL(IsActive, 1) = 1
    ORDER BY WorkCenterName

    SELECT
      Employees.EmployeeID,
      COALESCE(
        NULLIF(LTRIM(RTRIM(CAST(Employees.EmployeeName AS nvarchar(100)) COLLATE DATABASE_DEFAULT)), N''),
        ${getDarwinFullNameExpression('Darwin')}
      ) AS EmployeeName,
      Employees.Role,
      NULLIF(LTRIM(RTRIM(Darwin.Designation_Name)), N'') AS Designation,
      NULLIF(LTRIM(RTRIM(Darwin.Department_Name)), N'') AS Department
    FROM dbo.Employees AS Employees
    LEFT JOIN [Employee_DB].[dbo].[Darwain_Employee_Master] AS Darwin
      ON Darwin.Employee_Id COLLATE DATABASE_DEFAULT =
        Employees.EmployeeID COLLATE DATABASE_DEFAULT
    WHERE ISNULL(Employees.IsActive, 1) = 1
    ORDER BY EmployeeName, Employees.EmployeeID

    SELECT
      QualityUsers.EmployeeID,
      QualityUsers.EmployeeName,
      QualityUsers.Role
    FROM (
      SELECT
        CAST(Role_Auth.UserID AS nvarchar(50)) COLLATE DATABASE_DEFAULT AS EmployeeID,
        COALESCE(
          MAX(NULLIF(LTRIM(RTRIM(CAST(Employee_Master.Employee_Name AS nvarchar(100)) COLLATE DATABASE_DEFAULT)), N'')),
          MAX(NULLIF(LTRIM(RTRIM(CAST(Employees.EmployeeName AS nvarchar(100)) COLLATE DATABASE_DEFAULT)), N'')),
          CAST(Role_Auth.UserID AS nvarchar(100)) COLLATE DATABASE_DEFAULT
        ) AS EmployeeName,
        MIN(Role_Master.Role_Desc) COLLATE DATABASE_DEFAULT AS Role
      FROM dbo.Role_Auth
      INNER JOIN dbo.Role_Master
        ON Role_Master.Role_ID = Role_Auth.Role_ID
      LEFT JOIN [Employee_DB].[dbo].[Employee_Master] AS Employee_Master
        ON CAST(Employee_Master.Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT =
          Role_Auth.UserID COLLATE DATABASE_DEFAULT
      LEFT JOIN dbo.Employees AS Employees
        ON Employees.EmployeeID COLLATE DATABASE_DEFAULT =
          Role_Auth.UserID COLLATE DATABASE_DEFAULT
        AND ISNULL(Employees.IsActive, 1) = 1
      WHERE ISNULL(Role_Auth.IsActive, 1) = 1
        AND ISNULL(Role_Master.IsActive, 1) = 1
        AND ISNULL(Employee_Master.Status, 1) = 1
        AND ${getQualityRolePredicate('Role_Auth', 'Role_Master')}
      GROUP BY Role_Auth.UserID
    ) AS QualityUsers
    ORDER BY QualityUsers.EmployeeName, QualityUsers.EmployeeID

    SELECT
      Functions.FunctionID,
      Functions.FunctionName,
      ISNULL(Usage.AssignedCount, 0) AS AssignedCount,
      ${functionAuditSelect}
    FROM dbo.Function_Master AS Functions
    LEFT JOIN (
      SELECT FunctionID, COUNT(*) AS AssignedCount
      FROM dbo.Reporting_Team_Master
      WHERE ISNULL(IsActive, 1) = 1
      GROUP BY FunctionID
    ) AS Usage
      ON Usage.FunctionID = Functions.FunctionID
    ${functionActiveFilter}
    ORDER BY Functions.FunctionName
  `),
    getWeightToleranceConfig(),
  ]);

  const recordsets = result.recordsets as [
    sql.IRecordSet<ShiftRecord>,
    sql.IRecordSet<WorkCenterRecord>,
    sql.IRecordSet<EmployeeRecord>,
    sql.IRecordSet<EmployeeRecord>,
    sql.IRecordSet<FunctionRecord>,
  ];

  return {
    shifts: recordsets[0] ?? [],
    workCenters: recordsets[1] ?? [],
    employees: recordsets[2] ?? [],
    qualityEmployees: recordsets[3] ?? [],
    functions: recordsets[4] ?? [],
    toleranceKg: toleranceConfig.toleranceKg,
    toleranceUpdatedBy: toleranceConfig.updatedBy,
    toleranceUpdatedAt: toleranceConfig.updatedAt,
  };
}

export async function lookupDarwinEmployeeProfile(
  lookupEmployeeId: string,
): Promise<DarwinEmployeeLookup> {
  const pool = await getConnection();
  const result = await pool
    .request()
    .input('LookupEmployeeID', sql.NVarChar(50), lookupEmployeeId)
    .query(`
      SELECT TOP (1)
        CAST(Darwin.Employee_Id AS nvarchar(50)) AS EmployeeID,
        ${getDarwinFullNameExpression('Darwin')} AS EmployeeName,
        NULLIF(LTRIM(RTRIM(Darwin.Designation_Name)), N'') AS Designation,
        NULLIF(LTRIM(RTRIM(Darwin.Department_Name)), N'') AS Department,
        NULLIF(LTRIM(RTRIM(Darwin.[Company_Email_Id])), N'') AS Email
      FROM [Employee_DB].[dbo].[Darwain_Employee_Master] AS Darwin
      WHERE Darwin.Employee_Id COLLATE DATABASE_DEFAULT =
        @LookupEmployeeID COLLATE DATABASE_DEFAULT

      SELECT DISTINCT r.Role_Desc
      FROM dbo.Role_Auth AS ra
      INNER JOIN dbo.Role_Master AS r
        ON r.Role_ID = ra.Role_ID
        AND ISNULL(r.IsActive, 1) = 1
      WHERE ra.UserID COLLATE DATABASE_DEFAULT =
        @LookupEmployeeID COLLATE DATABASE_DEFAULT
        AND ISNULL(ra.IsActive, 1) = 1
      ORDER BY r.Role_Desc

      SELECT TOP (1)
        EmployeeID,
        EmployeeName,
        Role
      FROM dbo.Employees
      WHERE EmployeeID COLLATE DATABASE_DEFAULT =
        @LookupEmployeeID COLLATE DATABASE_DEFAULT
        AND ISNULL(IsActive, 1) = 1
    `);

  const recordsets = result.recordsets as [
    sql.IRecordSet<{
      EmployeeID: string;
      EmployeeName: string | null;
      Designation: string | null;
      Department: string | null;
      Email: string | null;
    }>,
    sql.IRecordSet<{ Role_Desc: string | null }>,
    sql.IRecordSet<EmployeeRecord>,
  ];

  const darwinRow = recordsets[0]?.[0];
  if (!darwinRow) {
    throw new ApiError(
      404,
      'Employee ID was not found in Darwin employee master.',
    );
  }

  const samRoles = (recordsets[1] ?? [])
    .map((item) => item.Role_Desc?.trim())
    .filter((role): role is string => Boolean(role));

  const existingEmployee = recordsets[2]?.[0];
  const suggestedRoleRaw =
    samRoles.length > 0
      ? samRoles.join(', ')
      : darwinRow.Designation?.trim() || null;

  return {
    EmployeeID: darwinRow.EmployeeID.trim(),
    EmployeeName: darwinRow.EmployeeName?.trim() || darwinRow.EmployeeID.trim(),
    Designation: darwinRow.Designation ?? null,
    Department: darwinRow.Department ?? null,
    Email: darwinRow.Email ?? null,
    SamRoles: samRoles,
    SuggestedRole: suggestedRoleRaw
      ? suggestedRoleRaw.slice(0, 50).toUpperCase()
      : null,
    AlreadyInMaster: Boolean(existingEmployee),
    ExistingRole: existingEmployee?.Role?.trim().toUpperCase() ?? null,
  };
}

export async function updateWeightTolerance(
  updatedBy: string,
  toleranceKg: number,
) {
  const saved = await saveWeightToleranceConfig(toleranceKg, updatedBy);
  return {
    message: `Weight tolerance updated to ±${saved.toleranceKg.toFixed(2)} kg for future entries.`,
    toleranceKg: saved.toleranceKg,
    toleranceUpdatedBy: saved.updatedBy,
    toleranceUpdatedAt: saved.updatedAt,
  };
}

async function saveFunctionMaster(
  pool: sql.ConnectionPool,
  createdBy: string,
  rawName: string,
) {
  const meta = await getTableColumnMeta(pool, 'Function_Master');
  const maxNameLength = Math.min(100, meta.maxLength('functionname', 100));
  const functionName = rawName.trim();

  if (functionName.length > maxNameLength) {
    throw new ApiError(
      400,
      `Function name must not exceed ${maxNameLength} characters.`,
    );
  }

  const existing = await pool
    .request()
    .input('FunctionName', sql.NVarChar(100), functionName)
    .query(`
      SELECT TOP (1)
        FunctionID,
        ${meta.has('isactive') ? 'ISNULL(IsActive, 1) AS IsActive' : 'CAST(1 AS bit) AS IsActive'}
      FROM dbo.Function_Master
      WHERE LOWER(LTRIM(RTRIM(FunctionName))) = LOWER(@FunctionName)
    `);

  const existingRow = existing.recordset[0] as
    | { FunctionID: number; IsActive: boolean | number }
    | undefined;

  if (existingRow && Boolean(existingRow.IsActive)) {
    throw new ApiError(409, 'This function already exists.');
  }

  if (existingRow && meta.has('isactive')) {
    const auditClause = buildUpdateAuditClause(meta);
    const result = await pool
      .request()
      .input('FunctionID', sql.Int, existingRow.FunctionID)
      .input('FunctionName', sql.NVarChar(100), functionName)
      .input('UserID', sql.NVarChar(20), createdBy)
      .query(`
        UPDATE dbo.Function_Master
        SET FunctionName = @FunctionName,
            IsActive = 1
            ${auditClause ? `, ${auditClause}` : ''}
        OUTPUT INSERTED.FunctionID, INSERTED.FunctionName
        WHERE FunctionID = @FunctionID
      `);

    return {
      message: 'Function saved successfully.',
      item: result.recordset[0] as FunctionRecord | undefined,
    };
  }

  const insertCols = ['FunctionName'];
  const insertVals = ['@FunctionName'];

  if (meta.has('crby')) {
    insertCols.push('CrBy');
    insertVals.push('@CrBy');
  }
  if (meta.has('crdt')) {
    insertCols.push('CrDt');
    insertVals.push('GETDATE()');
  }
  if (meta.has('isactive')) {
    insertCols.push('IsActive');
    insertVals.push('1');
  }

  const usesIdentity =
    meta.columns.size === 0 || meta.isIdentity('functionid');

  if (usesIdentity) {
    const result = await pool
      .request()
      .input('FunctionName', sql.NVarChar(100), functionName)
      .input('CrBy', sql.NVarChar(20), createdBy)
      .query(`
        INSERT INTO dbo.Function_Master (${insertCols.join(', ')})
        OUTPUT INSERTED.FunctionID, INSERTED.FunctionName
        VALUES (${insertVals.join(', ')})
      `);

    return {
      message: 'Function saved successfully.',
      item: result.recordset[0] as FunctionRecord | undefined,
    };
  }

  const tx = new sql.Transaction(pool);
  await tx.begin();

  try {
    const nextCols = ['FunctionID', ...insertCols];
    const nextVals = ['@NextFunctionID', ...insertVals];
    const nextResult = await new sql.Request(tx)
      .input('FunctionName', sql.NVarChar(100), functionName)
      .input('CrBy', sql.NVarChar(20), createdBy)
      .query(`
        DECLARE @NextFunctionID int;
        SELECT @NextFunctionID = ISNULL(MAX(FunctionID), 0) + 1
        FROM dbo.Function_Master WITH (UPDLOCK, HOLDLOCK);

        INSERT INTO dbo.Function_Master (${nextCols.join(', ')})
        OUTPUT INSERTED.FunctionID, INSERTED.FunctionName
        VALUES (${nextVals.join(', ')});
      `);

    await tx.commit();
    return {
      message: 'Function saved successfully.',
      item: nextResult.recordset[0] as FunctionRecord | undefined,
    };
  } catch (error) {
    await tx.rollback().catch(() => undefined);
    throw error;
  }
}

export async function saveMasterData(
  createdBy: string,
  input: SaveMasterDataInput,
) {
  const pool = await getConnection();

  if (input.type === 'function') {
    if (!input.name) {
      throw new ApiError(400, 'Function name is required.');
    }
    return saveFunctionMaster(pool, createdBy, input.name);
  }

  if (input.type === 'shift') {
    if (!input.name) {
      throw new ApiError(400, 'Name is required.');
    }

    const existing = await pool
      .request()
      .input('ShiftName', sql.VarChar(10), input.name)
      .query(`
        SELECT TOP (1) ShiftID, ISNULL(IsActive, 1) AS IsActive
        FROM dbo.Shifts
        WHERE LOWER(LTRIM(RTRIM(ShiftName))) = LOWER(@ShiftName)
      `);

    const existingRow = existing.recordset[0] as
      | { ShiftID: number; IsActive: boolean | number }
      | undefined;

    if (existingRow && Boolean(existingRow.IsActive)) {
      throw new ApiError(409, 'This shift already exists.');
    }

    if (existingRow) {
      const meta = await getTableColumnMeta(pool, 'Shifts');
      const auditClause = buildUpdateAuditClause(meta);
      const result = await pool
        .request()
        .input('ShiftID', sql.Int, existingRow.ShiftID)
        .input('ShiftName', sql.VarChar(10), input.name)
        .input('UserID', sql.VarChar(20), createdBy)
        .query(`
          UPDATE dbo.Shifts
          SET ShiftName = @ShiftName,
              IsActive = 1
              ${auditClause ? `, ${auditClause}` : ''}
          OUTPUT INSERTED.ShiftID, INSERTED.ShiftName
          WHERE ShiftID = @ShiftID
        `);

      return {
        message: 'Shift saved successfully.',
        item: result.recordset[0] as ShiftRecord | undefined,
      };
    }

    const result = await pool
      .request()
      .input('ShiftName', sql.VarChar(10), input.name)
      .input('CrBy', sql.VarChar(20), createdBy)
      .query(`
        INSERT INTO dbo.Shifts (ShiftName, CrBy, CrDt, IsActive)
        OUTPUT INSERTED.ShiftID, INSERTED.ShiftName
        VALUES (@ShiftName, @CrBy, GETDATE(), 1)
      `);

    return {
      message: 'Shift saved successfully.',
      item: result.recordset[0] as ShiftRecord | undefined,
    };
  }

  if (input.type === 'employee') {
    if (!input.employeeId) {
      throw new ApiError(400, 'Employee ID is required.');
    }

    const darwinLookup = await pool
      .request()
      .input('EmployeeID', sql.NVarChar(50), input.employeeId)
      .query(`
        SELECT TOP (1)
          CAST(Darwin.Employee_Id AS nvarchar(50)) AS EmployeeID,
          ${getDarwinFullNameExpression('Darwin')} AS EmployeeName,
          NULLIF(LTRIM(RTRIM(Darwin.Designation_Name)), N'') AS Designation,
          NULLIF(LTRIM(RTRIM(Darwin.Department_Name)), N'') AS Department
        FROM [Employee_DB].[dbo].[Darwain_Employee_Master] AS Darwin
        WHERE Darwin.Employee_Id COLLATE DATABASE_DEFAULT =
          @EmployeeID COLLATE DATABASE_DEFAULT

        SELECT DISTINCT r.Role_Desc
        FROM dbo.Role_Auth AS ra
        INNER JOIN dbo.Role_Master AS r
          ON r.Role_ID = ra.Role_ID
          AND ISNULL(r.IsActive, 1) = 1
        WHERE ra.UserID COLLATE DATABASE_DEFAULT =
          @EmployeeID COLLATE DATABASE_DEFAULT
          AND ISNULL(ra.IsActive, 1) = 1
        ORDER BY r.Role_Desc

        SELECT TOP (1)
          EmployeeID,
          ISNULL(IsActive, 1) AS IsActive
        FROM dbo.Employees
        WHERE EmployeeID COLLATE DATABASE_DEFAULT =
          @EmployeeID COLLATE DATABASE_DEFAULT
      `);

    const lookupRecordsets = darwinLookup.recordsets as [
      sql.IRecordSet<{
        EmployeeID: string;
        EmployeeName: string | null;
        Designation: string | null;
        Department: string | null;
      }>,
      sql.IRecordSet<{ Role_Desc: string | null }>,
      sql.IRecordSet<{ EmployeeID: string; IsActive: boolean | number }>,
    ];

    const darwinRow = lookupRecordsets[0]?.[0];
    if (!darwinRow) {
      throw new ApiError(
        400,
        'Employee ID was not found in Darwin employee master.',
      );
    }

    const existingEmployee = lookupRecordsets[2]?.[0];
    if (existingEmployee && Boolean(existingEmployee.IsActive)) {
      throw new ApiError(409, 'This employee already exists.');
    }

    const canonicalId = darwinRow.EmployeeID.trim();
    const resolvedName = (
      darwinRow.EmployeeName?.trim() ||
      input.name?.trim() ||
      canonicalId
    ).slice(0, 100);

    const samRoles = (lookupRecordsets[1] ?? [])
      .map((item) => item.Role_Desc?.trim())
      .filter((role): role is string => Boolean(role));
    const fallbackRole =
      samRoles.length > 0
        ? samRoles.join(', ')
        : darwinRow.Designation?.trim() || null;
    const resolvedRole =
      (input.role?.trim() || fallbackRole)?.slice(0, 50).toUpperCase() || null;

    if (existingEmployee) {
      const meta = await getTableColumnMeta(pool, 'Employees');
      const auditClause = buildUpdateAuditClause(meta);
      const result = await pool
        .request()
        .input('EmployeeID', sql.NVarChar(50), existingEmployee.EmployeeID)
        .input('EmployeeName', sql.VarChar(100), resolvedName)
        .input('Role', sql.VarChar(50), resolvedRole)
        .input('UserID', sql.VarChar(20), createdBy)
        .query(`
          UPDATE dbo.Employees
          SET EmployeeName = @EmployeeName,
              Role = @Role,
              IsActive = 1
              ${auditClause ? `, ${auditClause}` : ''}
          OUTPUT INSERTED.EmployeeID, INSERTED.EmployeeName, INSERTED.Role
          WHERE EmployeeID = @EmployeeID
        `);

      const saved = result.recordset[0] as EmployeeRecord | undefined;
      return {
        message: 'Employee saved successfully from Darwin master.',
        item: saved
          ? {
              ...saved,
              Designation: darwinRow.Designation,
              Department: darwinRow.Department,
            }
          : undefined,
      };
    }

    const result = await pool
      .request()
      .input('EmployeeID', sql.NVarChar(50), canonicalId)
      .input('EmployeeName', sql.VarChar(100), resolvedName)
      .input('Role', sql.VarChar(50), resolvedRole)
      .input('CrBy', sql.VarChar(20), createdBy)
      .query(`
        INSERT INTO dbo.Employees (
          EmployeeID,
          EmployeeName,
          Role,
          CrBy,
          CrDt,
          IsActive
        )
        OUTPUT INSERTED.EmployeeID, INSERTED.EmployeeName, INSERTED.Role
        VALUES (
          @EmployeeID,
          @EmployeeName,
          @Role,
          @CrBy,
          GETDATE(),
          1
        )
      `);

    const saved = result.recordset[0] as EmployeeRecord | undefined;
    return {
      message: 'Employee saved successfully from Darwin master.',
      item: saved
        ? {
            ...saved,
            Designation: darwinRow.Designation,
            Department: darwinRow.Department,
          }
        : undefined,
    };
  }

  if (!input.name) {
    throw new ApiError(400, 'Name is required.');
  }

  const existing = await pool
    .request()
    .input('WorkCenterName', sql.VarChar(100), input.name)
    .query(`
      SELECT TOP (1) WorkCenterID, ISNULL(IsActive, 1) AS IsActive
      FROM dbo.WorkCenters
      WHERE LOWER(LTRIM(RTRIM(WorkCenterName))) = LOWER(@WorkCenterName)
    `);

  const existingRow = existing.recordset[0] as
    | { WorkCenterID: number; IsActive: boolean | number }
    | undefined;

  if (existingRow && Boolean(existingRow.IsActive)) {
    throw new ApiError(409, 'This work center already exists.');
  }

  if (existingRow) {
    const meta = await getTableColumnMeta(pool, 'WorkCenters');
    const auditClause = buildUpdateAuditClause(meta);
    const result = await pool
      .request()
      .input('WorkCenterID', sql.Int, existingRow.WorkCenterID)
      .input('WorkCenterName', sql.VarChar(100), input.name)
      .input('UserID', sql.VarChar(20), createdBy)
      .query(`
        UPDATE dbo.WorkCenters
        SET WorkCenterName = @WorkCenterName,
            IsActive = 1
            ${auditClause ? `, ${auditClause}` : ''}
        OUTPUT INSERTED.WorkCenterID, INSERTED.WorkCenterName
        WHERE WorkCenterID = @WorkCenterID
      `);

    return {
      message: 'Work center saved successfully.',
      item: result.recordset[0] as WorkCenterRecord | undefined,
    };
  }

  const result = await pool
    .request()
    .input('WorkCenterName', sql.VarChar(100), input.name)
    .input('CrBy', sql.VarChar(20), createdBy)
    .query(`
      INSERT INTO dbo.WorkCenters (WorkCenterName, CrBy, CrDt, IsActive)
      OUTPUT INSERTED.WorkCenterID, INSERTED.WorkCenterName
      VALUES (@WorkCenterName, @CrBy, GETDATE(), 1)
    `);

  return {
    message: 'Work center saved successfully.',
    item: result.recordset[0] as WorkCenterRecord | undefined,
  };
}

export async function updateMasterData(
  updatedBy: string,
  input: UpdateMasterDataInput,
) {
  const pool = await getConnection();

  if (input.type === 'function') {
    const functionId = Number(input.id);
    if (!Number.isInteger(functionId) || functionId <= 0) {
      throw new ApiError(400, 'Function ID is invalid.');
    }

    const functionName = input.name?.trim();
    if (!functionName) {
      throw new ApiError(400, 'Function name is required.');
    }

    const meta = await getTableColumnMeta(pool, 'Function_Master');
    const maxLen = Math.min(100, meta.maxLength('functionname', 100));
    if (functionName.length > maxLen) {
      throw new ApiError(
        400,
        `Function name must not exceed ${maxLen} characters.`,
      );
    }

    const duplicate = await pool
      .request()
      .input('FunctionID', sql.Int, functionId)
      .input('FunctionName', sql.NVarChar(100), functionName)
      .query(`
        SELECT TOP (1) FunctionID
        FROM dbo.Function_Master
        WHERE LOWER(LTRIM(RTRIM(FunctionName))) = LOWER(@FunctionName)
          AND FunctionID <> @FunctionID
          ${meta.has('isactive') ? 'AND ISNULL(IsActive, 1) = 1' : ''}
      `);

    if (duplicate.recordset.length > 0) {
      throw new ApiError(409, 'Another active function already uses this name.');
    }

    const auditClause = buildUpdateAuditClause(meta);
    const result = await pool
      .request()
      .input('FunctionID', sql.Int, functionId)
      .input('FunctionName', sql.NVarChar(100), functionName)
      .input('UserID', sql.NVarChar(20), updatedBy)
      .query(`
        UPDATE dbo.Function_Master
        SET FunctionName = @FunctionName
            ${auditClause ? `, ${auditClause}` : ''}
        OUTPUT INSERTED.FunctionID, INSERTED.FunctionName
        WHERE FunctionID = @FunctionID
          ${meta.has('isactive') ? 'AND ISNULL(IsActive, 1) = 1' : ''}
      `);

    if (result.recordset.length === 0) {
      throw new ApiError(404, 'Active function was not found.');
    }

    return {
      message: 'Function updated successfully.',
      item: result.recordset[0] as FunctionRecord,
    };
  }

  if (input.type === 'shift') {
    const shiftId = Number(input.id);
    if (!Number.isInteger(shiftId) || shiftId <= 0) {
      throw new ApiError(400, 'Shift ID is invalid.');
    }

    const shiftName = input.name?.trim();
    if (!shiftName) {
      throw new ApiError(400, 'Shift name is required.');
    }

    const duplicate = await pool
      .request()
      .input('ShiftID', sql.Int, shiftId)
      .input('ShiftName', sql.VarChar(10), shiftName)
      .query(`
        SELECT TOP (1) ShiftID
        FROM dbo.Shifts
        WHERE LOWER(LTRIM(RTRIM(ShiftName))) = LOWER(@ShiftName)
          AND ShiftID <> @ShiftID
          AND ISNULL(IsActive, 1) = 1
      `);

    if (duplicate.recordset.length > 0) {
      throw new ApiError(409, 'Another active shift already uses this name.');
    }

    const meta = await getTableColumnMeta(pool, 'Shifts');
    const auditClause = buildUpdateAuditClause(meta);
    const result = await pool
      .request()
      .input('ShiftID', sql.Int, shiftId)
      .input('ShiftName', sql.VarChar(10), shiftName)
      .input('UserID', sql.VarChar(20), updatedBy)
      .query(`
        UPDATE dbo.Shifts
        SET ShiftName = @ShiftName
            ${auditClause ? `, ${auditClause}` : ''}
        OUTPUT INSERTED.ShiftID, INSERTED.ShiftName
        WHERE ShiftID = @ShiftID
          AND ISNULL(IsActive, 1) = 1
      `);

    if (result.recordset.length === 0) {
      throw new ApiError(404, 'Active shift was not found.');
    }

    return {
      message: 'Shift updated successfully.',
      item: result.recordset[0] as ShiftRecord,
    };
  }

  if (input.type === 'work-center') {
    const workCenterId = Number(input.id);
    if (!Number.isInteger(workCenterId) || workCenterId <= 0) {
      throw new ApiError(400, 'Work center ID is invalid.');
    }

    const workCenterName = input.name?.trim();
    if (!workCenterName) {
      throw new ApiError(400, 'Work center name is required.');
    }

    const duplicate = await pool
      .request()
      .input('WorkCenterID', sql.Int, workCenterId)
      .input('WorkCenterName', sql.VarChar(100), workCenterName)
      .query(`
        SELECT TOP (1) WorkCenterID
        FROM dbo.WorkCenters
        WHERE LOWER(LTRIM(RTRIM(WorkCenterName))) = LOWER(@WorkCenterName)
          AND WorkCenterID <> @WorkCenterID
          AND ISNULL(IsActive, 1) = 1
      `);

    if (duplicate.recordset.length > 0) {
      throw new ApiError(
        409,
        'Another active work center already uses this name.',
      );
    }

    const meta = await getTableColumnMeta(pool, 'WorkCenters');
    const auditClause = buildUpdateAuditClause(meta);
    const result = await pool
      .request()
      .input('WorkCenterID', sql.Int, workCenterId)
      .input('WorkCenterName', sql.VarChar(100), workCenterName)
      .input('UserID', sql.VarChar(20), updatedBy)
      .query(`
        UPDATE dbo.WorkCenters
        SET WorkCenterName = @WorkCenterName
            ${auditClause ? `, ${auditClause}` : ''}
        OUTPUT INSERTED.WorkCenterID, INSERTED.WorkCenterName
        WHERE WorkCenterID = @WorkCenterID
          AND ISNULL(IsActive, 1) = 1
      `);

    if (result.recordset.length === 0) {
      throw new ApiError(404, 'Active work center was not found.');
    }

    return {
      message: 'Work center updated successfully.',
      item: result.recordset[0] as WorkCenterRecord,
    };
  }

  const employeeId = String(input.id).trim();
  if (!employeeId) {
    throw new ApiError(400, 'Employee ID is invalid.');
  }

  const [meta, darwinRes] = await Promise.all([
    getTableColumnMeta(pool, 'Employees'),
    pool
      .request()
      .input('EmployeeID', sql.NVarChar(50), employeeId)
      .query(`
        SELECT TOP (1)
          ${getDarwinFullNameExpression('Darwin')} AS EmployeeName
        FROM [Employee_DB].[dbo].[Darwain_Employee_Master] AS Darwin
        WHERE Darwin.Employee_Id COLLATE DATABASE_DEFAULT =
          @EmployeeID COLLATE DATABASE_DEFAULT
      `),
  ]);

  const darwinName = (
    darwinRes.recordset[0] as { EmployeeName: string | null } | undefined
  )?.EmployeeName?.trim();
  const auditClause = buildUpdateAuditClause(meta);
  const nextRole = input.role?.trim()
    ? input.role.trim().slice(0, 50).toUpperCase()
    : null;

  const result = await pool
    .request()
    .input('EmployeeID', sql.NVarChar(50), employeeId)
    .input('EmployeeName', sql.VarChar(100), darwinName?.slice(0, 100) ?? null)
    .input('Role', sql.VarChar(50), nextRole)
    .input('UserID', sql.VarChar(20), updatedBy)
    .query(`
      UPDATE dbo.Employees
      SET Role = @Role,
          EmployeeName = COALESCE(@EmployeeName, EmployeeName)
          ${auditClause ? `, ${auditClause}` : ''}
      OUTPUT INSERTED.EmployeeID, INSERTED.EmployeeName, INSERTED.Role
      WHERE EmployeeID COLLATE DATABASE_DEFAULT = @EmployeeID COLLATE DATABASE_DEFAULT
        AND ISNULL(IsActive, 1) = 1
    `);

  if (result.recordset.length === 0) {
    throw new ApiError(404, 'Active employee was not found.');
  }

  return {
    message: 'Employee updated successfully.',
    item: result.recordset[0] as EmployeeRecord,
  };
}

export async function deactivateMasterData(
  updatedBy: string,
  type: MasterEntityType,
  rawId: string,
) {
  const pool = await getConnection();

  if (type === 'function') {
    const functionId = Number(rawId);
    if (!Number.isInteger(functionId) || functionId <= 0) {
      throw new ApiError(400, 'Function ID is invalid.');
    }

    const usage = await pool
      .request()
      .input('FunctionID', sql.Int, functionId)
      .query(`
        SELECT COUNT(*) AS ActiveCount
        FROM dbo.Reporting_Team_Master
        WHERE FunctionID = @FunctionID
          AND ISNULL(IsActive, 1) = 1
      `);

    const activeCount = Number(usage.recordset[0]?.ActiveCount ?? 0);
    if (activeCount > 0) {
      throw new ApiError(
        409,
        `Cannot deactivate this function while ${activeCount} active reporting assignment${activeCount === 1 ? '' : 's'} reference it.`,
      );
    }

    const meta = await getTableColumnMeta(pool, 'Function_Master');
    if (meta.has('isactive')) {
      const auditClause = buildUpdateAuditClause(meta);
      const result = await pool
        .request()
        .input('FunctionID', sql.Int, functionId)
        .input('UserID', sql.NVarChar(20), updatedBy)
        .query(`
          UPDATE dbo.Function_Master
          SET IsActive = 0
              ${auditClause ? `, ${auditClause}` : ''}
          OUTPUT INSERTED.FunctionID
          WHERE FunctionID = @FunctionID
            AND ISNULL(IsActive, 1) = 1
        `);

      if (result.recordset.length === 0) {
        throw new ApiError(404, 'Active function was not found.');
      }
    } else {
      const historical = await pool
        .request()
        .input('FunctionID', sql.Int, functionId)
        .query(`
          SELECT TOP (1) EmployeeCode
          FROM dbo.Reporting_Team_Master
          WHERE FunctionID = @FunctionID
        `);

      if (historical.recordset.length > 0) {
        throw new ApiError(
          409,
          'Cannot delete this function because historical reporting assignments reference it.',
        );
      }

      const result = await pool
        .request()
        .input('FunctionID', sql.Int, functionId)
        .query(`
          DELETE FROM dbo.Function_Master
          OUTPUT DELETED.FunctionID
          WHERE FunctionID = @FunctionID
        `);

      if (result.recordset.length === 0) {
        throw new ApiError(404, 'Function was not found.');
      }
    }

    return { message: 'Function deactivated successfully.' };
  }

  if (type === 'shift') {
    const shiftId = Number(rawId);
    if (!Number.isInteger(shiftId) || shiftId <= 0) {
      throw new ApiError(400, 'Shift ID is invalid.');
    }

    const meta = await getTableColumnMeta(pool, 'Shifts');
    const auditClause = buildUpdateAuditClause(meta);
    const result = await pool
      .request()
      .input('ShiftID', sql.Int, shiftId)
      .input('UserID', sql.VarChar(20), updatedBy)
      .query(`
        UPDATE dbo.Shifts
        SET IsActive = 0
            ${auditClause ? `, ${auditClause}` : ''}
        OUTPUT INSERTED.ShiftID
        WHERE ShiftID = @ShiftID
          AND ISNULL(IsActive, 1) = 1
      `);

    if (result.recordset.length === 0) {
      throw new ApiError(404, 'Active shift was not found.');
    }

    return { message: 'Shift deactivated successfully.' };
  }

  if (type === 'work-center') {
    const workCenterId = Number(rawId);
    if (!Number.isInteger(workCenterId) || workCenterId <= 0) {
      throw new ApiError(400, 'Work center ID is invalid.');
    }

    const meta = await getTableColumnMeta(pool, 'WorkCenters');
    const auditClause = buildUpdateAuditClause(meta);
    const result = await pool
      .request()
      .input('WorkCenterID', sql.Int, workCenterId)
      .input('UserID', sql.VarChar(20), updatedBy)
      .query(`
        UPDATE dbo.WorkCenters
        SET IsActive = 0
            ${auditClause ? `, ${auditClause}` : ''}
        OUTPUT INSERTED.WorkCenterID
        WHERE WorkCenterID = @WorkCenterID
          AND ISNULL(IsActive, 1) = 1
      `);

    if (result.recordset.length === 0) {
      throw new ApiError(404, 'Active work center was not found.');
    }

    return { message: 'Work center deactivated successfully.' };
  }

  const employeeId = rawId.trim();
  if (!employeeId) {
    throw new ApiError(400, 'Employee ID is invalid.');
  }

  const meta = await getTableColumnMeta(pool, 'Employees');
  const auditClause = buildUpdateAuditClause(meta);
  const result = await pool
    .request()
    .input('EmployeeID', sql.NVarChar(50), employeeId)
    .input('UserID', sql.VarChar(20), updatedBy)
    .query(`
      UPDATE dbo.Employees
      SET IsActive = 0
          ${auditClause ? `, ${auditClause}` : ''}
      OUTPUT INSERTED.EmployeeID
      WHERE EmployeeID COLLATE DATABASE_DEFAULT = @EmployeeID COLLATE DATABASE_DEFAULT
        AND ISNULL(IsActive, 1) = 1
    `);

  if (result.recordset.length === 0) {
    throw new ApiError(404, 'Active employee was not found.');
  }

  return { message: `Employee ${employeeId} deactivated successfully.` };
}
