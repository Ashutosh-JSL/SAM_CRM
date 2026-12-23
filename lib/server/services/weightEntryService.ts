import { readFileSync } from 'fs';
import { join } from 'path';
import * as sql from 'mssql';
import { getConnection } from '@/lib/dbConnect';
import { sendEmail } from '@/lib/mailer';
import { ApiError } from '@/lib/server/errors';
import {
  escapeHtml,
  getDarwinFullNameExpression,
  getInstrumentationRolePredicate,
  getQualityRolePredicate,
} from '@/lib/server/sqlFragments';
import { getWeightToleranceConfig } from '@/lib/server/weightToleranceStore';

const HIGH_VARIANCE_BCC_EMAILS = [
  'ashutosh.agrawal@jindalstainless.com',
  'satyaban.meher@jindalstainless.com',
];

function renderHighVarianceEmailTemplate(data: {
  entryId: number;
  entryDate: string;
  entryTime: string;
  shiftName: string;
  workCenterName: string;
  standardWeight: string;
  actualWeight: string;
  weightDifference: string;
  toleranceKg: string;
  enteredBy: string;
  reportingOfficer: string;
  qualitySignBy: string;
  remark: string;
}): string {
  const templatePath = join(
    process.cwd(),
    'lib',
    'templates',
    'high-variance-weight-entry.html',
  );
  let template = readFileSync(templatePath, 'utf-8');

  const replacements: Record<string, string> = {
    '{entryId}': escapeHtml(String(data.entryId)),
    '{entryDate}': escapeHtml(data.entryDate),
    '{entryTime}': escapeHtml(data.entryTime),
    '{shiftName}': escapeHtml(data.shiftName),
    '{workCenterName}': escapeHtml(data.workCenterName),
    '{standardWeight}': escapeHtml(data.standardWeight),
    '{actualWeight}': escapeHtml(data.actualWeight),
    '{weightDifference}': escapeHtml(data.weightDifference),
    '{toleranceKg}': escapeHtml(data.toleranceKg),
    '{enteredBy}': escapeHtml(data.enteredBy),
    '{reportingOfficer}': escapeHtml(data.reportingOfficer),
    '{qualitySignBy}': escapeHtml(data.qualitySignBy),
    '{remark}': escapeHtml(data.remark),
    '{year}': String(new Date().getFullYear()),
  };

  Object.entries(replacements).forEach(([key, value]) => {
    template = template.replaceAll(key, value);
  });

  return template;
}

function dedupeEmails(values: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of values) {
    const email = raw?.trim();
    if (!email) {
      continue;
    }
    const key = email.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(email);
    }
  }

  return result;
}

async function sendHighVarianceWeightEntryEmail(
  pool: sql.ConnectionPool,
  params: {
    entryId: number;
    toleranceKg: number;
  },
): Promise<boolean> {
  const result = await pool
    .request()
    .input('EntryID', sql.Int, params.entryId)
    .query(`
      SELECT TOP (1)
        WeightEntries.EntryID,
        CONVERT(varchar(10), WeightEntries.EntryDate, 120) AS EntryDateOnly,
        CONVERT(varchar(8), WeightEntries.EntryDate, 108) AS EntryTimeOnly,
        Shifts.ShiftName,
        WorkCenters.WorkCenterName,
        WeightEntries.StandardWeight,
        WeightEntries.ActualWeight,
        WeightEntries.WeightDifference,
        WeightEntries.Remark,
        WeightEntries.EnteredBy,
        COALESCE(
          NULLIF(LTRIM(RTRIM(CAST(EnteredMaster.Employee_Name AS nvarchar(100)) COLLATE DATABASE_DEFAULT)), N''),
          NULLIF(LTRIM(RTRIM(CAST((${getDarwinFullNameExpression('EnteredDarwin')}) AS nvarchar(150)) COLLATE DATABASE_DEFAULT)), N'')
        ) AS EnteredByName,
        COALESCE(
          NULLIF(LTRIM(RTRIM(EnteredDarwin.[Company_Email_Id])), ''),
          NULLIF(LTRIM(RTRIM(EnteredMaster.E_MAIL)), '')
        ) AS EnteredByEmail,
        ReportingTeam.ReportingOfficer AS ReportingCode,
        ${getDarwinFullNameExpression('ReportingDarwin')} AS ReportingName,
        COALESCE(
          NULLIF(LTRIM(RTRIM(ReportingDarwin.[Company_Email_Id])), ''),
          NULLIF(LTRIM(RTRIM(ReportingMaster.E_MAIL)), '')
        ) AS ReportingEmail,
        WeightEntries.QualitySignBy,
        QualityEmployee.EmployeeName AS QualitySignByName
      FROM dbo.WeightEntries
      LEFT JOIN dbo.Shifts
        ON Shifts.ShiftID = WeightEntries.ShiftID
      LEFT JOIN dbo.WorkCenters
        ON WorkCenters.WorkCenterID = WeightEntries.WorkCenterID
      LEFT JOIN [Employee_DB].[dbo].[Employee_Master] AS EnteredMaster
        ON CAST(EnteredMaster.Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT =
          WeightEntries.EnteredBy COLLATE DATABASE_DEFAULT
      LEFT JOIN [Employee_DB].[dbo].[Darwain_Employee_Master] AS EnteredDarwin
        ON EnteredDarwin.Employee_Id COLLATE DATABASE_DEFAULT =
          WeightEntries.EnteredBy COLLATE DATABASE_DEFAULT
      LEFT JOIN dbo.Reporting_Team_Master AS ReportingTeam
        ON ReportingTeam.EmployeeCode COLLATE DATABASE_DEFAULT =
          WeightEntries.EnteredBy COLLATE DATABASE_DEFAULT
        AND ISNULL(ReportingTeam.IsActive, 1) = 1
      LEFT JOIN [Employee_DB].[dbo].[Employee_Master] AS ReportingMaster
        ON CAST(ReportingMaster.Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT =
          ReportingTeam.ReportingOfficer COLLATE DATABASE_DEFAULT
      LEFT JOIN [Employee_DB].[dbo].[Darwain_Employee_Master] AS ReportingDarwin
        ON ReportingDarwin.Employee_Id COLLATE DATABASE_DEFAULT =
          ReportingTeam.ReportingOfficer COLLATE DATABASE_DEFAULT
      LEFT JOIN dbo.Employees AS QualityEmployee
        ON QualityEmployee.EmployeeID = WeightEntries.QualitySignBy
      WHERE WeightEntries.EntryID = @EntryID;

      SELECT DISTINCT
        COALESCE(
          NULLIF(LTRIM(RTRIM(InstDarwin.[Company_Email_Id])), ''),
          NULLIF(LTRIM(RTRIM(InstMaster.E_MAIL)), '')
        ) AS Email
      FROM dbo.Role_Auth AS RoleAuth
      INNER JOIN dbo.Role_Master AS RoleMaster
        ON RoleMaster.Role_ID = RoleAuth.Role_ID
      LEFT JOIN [Employee_DB].[dbo].[Employee_Master] AS InstMaster
        ON CAST(InstMaster.Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT =
          RoleAuth.UserID COLLATE DATABASE_DEFAULT
      LEFT JOIN [Employee_DB].[dbo].[Darwain_Employee_Master] AS InstDarwin
        ON InstDarwin.Employee_Id COLLATE DATABASE_DEFAULT =
          RoleAuth.UserID COLLATE DATABASE_DEFAULT
      WHERE ISNULL(RoleAuth.IsActive, 1) = 1
        AND ISNULL(RoleMaster.IsActive, 1) = 1
        AND ISNULL(InstMaster.Status, 1) = 1
        AND ${getInstrumentationRolePredicate('RoleAuth', 'RoleMaster')};
    `);

  const recordsets = result.recordsets as [
    sql.IRecordSet<{
      EntryID: number;
      EntryDateOnly: string | null;
      EntryTimeOnly: string | null;
      ShiftName: string | null;
      WorkCenterName: string | null;
      StandardWeight: number | string | null;
      ActualWeight: number | string | null;
      WeightDifference: number | string | null;
      Remark: string | null;
      EnteredBy: string | null;
      EnteredByName: string | null;
      EnteredByEmail: string | null;
      ReportingCode: string | null;
      ReportingName: string | null;
      ReportingEmail: string | null;
      QualitySignBy: string | null;
      QualitySignByName: string | null;
    }>,
    sql.IRecordSet<{ Email: string | null }>,
  ];

  const entry = recordsets[0]?.[0];
  if (!entry) {
    console.warn(
      `[WeightEntry Mail] Entry #${params.entryId} not found for variance notification.`,
    );
    return false;
  }

  const instrumentationEmails = (recordsets[1] ?? []).map((row) => row.Email);
  const toEmails = dedupeEmails([
    entry.ReportingEmail,
    ...instrumentationEmails,
  ]);

  if (toEmails.length === 0) {
    console.warn(
      `[WeightEntry Mail] No TO recipients found (reporting/instrumentation) for entry #${params.entryId}.`,
    );
    return false;
  }

  const ccEmails = dedupeEmails([entry.EnteredByEmail]);
  const bccEmails = dedupeEmails(HIGH_VARIANCE_BCC_EMAILS);

  const stdNum = Number(entry.StandardWeight);
  const actNum = Number(entry.ActualWeight);
  const diffNum =
    entry.WeightDifference !== null && entry.WeightDifference !== undefined
      ? Number(entry.WeightDifference)
      : stdNum - actNum;

  const formatNum = (num: number) =>
    Number.isFinite(num) ? num.toFixed(2) : '-';

  const emailBody = renderHighVarianceEmailTemplate({
    entryId: entry.EntryID,
    entryDate: entry.EntryDateOnly ?? '-',
    entryTime: entry.EntryTimeOnly ?? '-',
    shiftName: entry.ShiftName ?? '-',
    workCenterName: entry.WorkCenterName ?? '-',
    standardWeight: formatNum(stdNum),
    actualWeight: formatNum(actNum),
    weightDifference: formatNum(diffNum),
    toleranceKg: formatNum(params.toleranceKg),
    enteredBy:
      [entry.EnteredByName, entry.EnteredBy].filter(Boolean).join(' - ') || '-',
    reportingOfficer:
      [entry.ReportingName, entry.ReportingCode].filter(Boolean).join(' - ') ||
      '-',
    qualitySignBy:
      [entry.QualitySignByName, entry.QualitySignBy]
        .filter(Boolean)
        .join(' - ') || '-',
    remark: entry.Remark?.trim() || '-',
  });

  const emailResult = await sendEmail({
    subject: `Action Required: Weight Variance Alert - Entry #${entry.EntryID} (${formatNum(diffNum)} kg)`,
    emailBody,
    toEmail: toEmails.join(', '),
    ccEmail: ccEmails.length > 0 ? ccEmails.join(', ') : undefined,
    bccEmail: bccEmails.join(', '),
  });

  if (!emailResult.success) {
    console.error(
      `[WeightEntry Mail] Failed to send variance alert for entry #${entry.EntryID}:`,
      emailResult.error?.message,
    );
    return false;
  }

  return true;
}

export type ApprovalStatus = 'Pending' | 'Approved' | 'Rejected';

export type CreateWeightEntryInput = {
  shiftId: number;
  workCenterId: number;
  standardWeight: number;
  actualWeight: number;
  operationSignBy: string | null;
  qualitySignBy: string | null;
  remark: string | null;
};

export type QualityDecision = 'Approved' | 'Rejected';

export type UpdateReportingApprovalInput = {
  entryIds: number[];
  approvalFor: string;
  sendToRole: string;
  reportingEmployeeCodes: string[];
  reportingEmployeeName: string;
  approvalStatus: ApprovalStatus;
  remark?: string | null;
};

export type UpdateQualityApprovalInput = {
  entryIds: number[];
  approvalStatus: QualityDecision;
  remark?: string | null;
};

export type RectifyInstrumentationInput = {
  entryIds: number[];
  remark: string;
};

type ApprovalTargetRow = {
  EntryID: number;
  EnteredBy: string | null;
  CrBy: string | null;
  QualitySignBy: string | null;
  ReportingApprovalStatus: string | null;
  ReportingOfficer: string | null;
  StandardWeight: number | string | null;
  ActualWeight: number | string | null;
  WeightDifference: number | string | null;
};

function getNumericWeightDifference(row: {
  WeightDifference: number | string | null;
  StandardWeight: number | string | null;
  ActualWeight: number | string | null;
}): number | null {
  if (
    row.WeightDifference !== null &&
    row.WeightDifference !== undefined &&
    row.WeightDifference !== ''
  ) {
    const parsed = Number(row.WeightDifference);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  const standard = Number(row.StandardWeight);
  const actual = Number(row.ActualWeight);
  if (Number.isFinite(standard) && Number.isFinite(actual)) {
    return standard - actual;
  }

  return null;
}

function formatNotRequiredToleranceStatus(toleranceKg: number): string {
  const formattedLimit = Number.isInteger(toleranceKg)
    ? String(toleranceKg)
    : Number(toleranceKg.toFixed(2)).toString();
  return `Not required (below tolerance - ${formattedLimit} kg)`;
}

function isNotRequiredStoredStatus(status: string | null | undefined): boolean {
  return Boolean(status?.trim().toLowerCase().startsWith('not required'));
}

let workflowSchemaReadyPromise: Promise<void> | null = null;

async function ensureWorkflowColumns(pool: sql.ConnectionPool) {
  if (!workflowSchemaReadyPromise) {
    workflowSchemaReadyPromise = pool
      .request()
      .query(`
        IF COL_LENGTH('dbo.WeightEntries', 'ToleranceKg') IS NULL
        BEGIN
          ALTER TABLE dbo.WeightEntries
          ADD ToleranceKg decimal(10, 2) NULL;
        END;

        IF COL_LENGTH('dbo.WeightEntries', 'ReportingApprovalStatus') BETWEEN 1 AND 79
        BEGIN
          ALTER TABLE dbo.WeightEntries
          ALTER COLUMN ReportingApprovalStatus varchar(80) NULL;
        END;

        IF COL_LENGTH('dbo.WeightEntries', 'ReportingApprovalRemark') IS NULL
        BEGIN
          ALTER TABLE dbo.WeightEntries
          ADD ReportingApprovalRemark varchar(500) NULL;
        END;

        IF COL_LENGTH('dbo.WeightEntries', 'QualityApprovalStatus') IS NULL
        BEGIN
          ALTER TABLE dbo.WeightEntries
          ADD
            QualityApprovalStatus varchar(20) NULL,
            QualityApprovalBy varchar(20) NULL,
            QualityApprovalDt datetime NULL;
        END;

        IF COL_LENGTH('dbo.WeightEntries', 'QualityApprovalRemark') IS NULL
        BEGIN
          ALTER TABLE dbo.WeightEntries
          ADD QualityApprovalRemark varchar(500) NULL;
        END;

        IF COL_LENGTH('dbo.WeightEntries', 'InstrumentationStatus') IS NULL
        BEGIN
          ALTER TABLE dbo.WeightEntries
          ADD
            InstrumentationStatus varchar(80) NULL,
            InstrumentationRemark varchar(500) NULL,
            InstrumentationBy varchar(20) NULL,
            InstrumentationDt datetime NULL;
        END
        ELSE IF COL_LENGTH('dbo.WeightEntries', 'InstrumentationStatus') BETWEEN 1 AND 79
        BEGIN
          ALTER TABLE dbo.WeightEntries
          ALTER COLUMN InstrumentationStatus varchar(80) NULL;
        END;
      `)
      .then(() => undefined)
      .catch((error) => {
        workflowSchemaReadyPromise = null;
        throw error;
      });
  }

  return workflowSchemaReadyPromise;
}

const WEIGHT_ENTRY_BASE_SELECT = `
  WeightEntries.EntryID,
  CONVERT(varchar(19), WeightEntries.EntryDate, 120) AS EntryDate,
  Shifts.ShiftName,
  WorkCenters.WorkCenterName,
  Functions.FunctionName,
  WeightEntries.StandardWeight,
  WeightEntries.ActualWeight,
  WeightEntries.WeightDifference,
  WeightEntries.ToleranceKg,
  WeightEntries.EnteredBy,
  COALESCE(
    NULLIF(LTRIM(RTRIM(CAST(EnteredMaster.Employee_Name AS nvarchar(100)) COLLATE DATABASE_DEFAULT)), N''),
    NULLIF(LTRIM(RTRIM(CAST((${getDarwinFullNameExpression('DarwainEntered')}) AS nvarchar(150)) COLLATE DATABASE_DEFAULT)), N''),
    NULLIF(LTRIM(RTRIM(CAST(EnteredEmployee.EmployeeName AS nvarchar(100)) COLLATE DATABASE_DEFAULT)), N'')
  ) AS EnteredByName,
  DarwainEntered.Department_Name AS DepartmentName,
  ReportingTeam.ReportingOfficer AS ReportingEmployeeCode,
  ${getDarwinFullNameExpression('ReportingDarwin')} AS ReportingName,
  WeightEntries.OperationSignBy,
  OperationEmployee.EmployeeName AS OperationSignByName,
  WeightEntries.QualitySignBy,
  QualityEmployee.EmployeeName AS QualitySignByName,
  CONVERT(varchar(19), WeightEntries.QualitySignTime, 120) AS QualitySignTime,
  WeightEntries.Remark,
  WeightEntries.CrBy,
  COALESCE(
    NULLIF(LTRIM(RTRIM(CAST(CreatedMaster.Employee_Name AS nvarchar(100)) COLLATE DATABASE_DEFAULT)), N''),
    NULLIF(LTRIM(RTRIM(CAST(CreatedEmployee.EmployeeName AS nvarchar(100)) COLLATE DATABASE_DEFAULT)), N'')
  ) AS CrByName,
  WeightEntries.CrDt,
  WeightEntries.ReportingApprovalStatus,
  WeightEntries.ReportingApprovalBy,
  CONVERT(varchar(19), WeightEntries.ReportingApprovalDt, 120) AS ReportingApprovalDt,
  WeightEntries.ReportingApprovalRemark,
  COALESCE(
    NULLIF(LTRIM(RTRIM(WeightEntries.QualityApprovalStatus)), ''),
    CASE
      WHEN WeightEntries.QualitySignBy IS NOT NULL THEN 'Pending'
      ELSE NULL
    END
  ) AS QualityApprovalStatus,
  WeightEntries.QualityApprovalBy,
  CONVERT(varchar(19), WeightEntries.QualityApprovalDt, 120) AS QualityApprovalDt,
  WeightEntries.QualityApprovalRemark,
  NULLIF(LTRIM(RTRIM(WeightEntries.InstrumentationStatus)), '') AS InstrumentationStatus,
  WeightEntries.InstrumentationRemark,
  WeightEntries.InstrumentationBy,
  NULLIF(LTRIM(RTRIM(CAST(InstrumentationMaster.Employee_Name AS nvarchar(100)) COLLATE DATABASE_DEFAULT)), N'') AS InstrumentationByName,
  CONVERT(varchar(19), WeightEntries.InstrumentationDt, 120) AS InstrumentationDt
FROM dbo.WeightEntries
LEFT JOIN dbo.Shifts
  ON Shifts.ShiftID = WeightEntries.ShiftID
LEFT JOIN dbo.WorkCenters
  ON WorkCenters.WorkCenterID = WeightEntries.WorkCenterID
LEFT JOIN dbo.Employees AS EnteredEmployee
  ON EnteredEmployee.EmployeeID COLLATE DATABASE_DEFAULT =
    WeightEntries.EnteredBy COLLATE DATABASE_DEFAULT
LEFT JOIN [Employee_DB].[dbo].[Employee_Master] AS EnteredMaster
  ON CAST(EnteredMaster.Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT =
    WeightEntries.EnteredBy COLLATE DATABASE_DEFAULT
LEFT JOIN [Employee_DB].[dbo].[Darwain_Employee_Master] AS DarwainEntered
  ON DarwainEntered.Employee_Id COLLATE DATABASE_DEFAULT = WeightEntries.EnteredBy COLLATE DATABASE_DEFAULT
LEFT JOIN dbo.Reporting_Team_Master AS ReportingTeam
  ON ReportingTeam.EmployeeCode COLLATE DATABASE_DEFAULT = WeightEntries.EnteredBy COLLATE DATABASE_DEFAULT
  AND ISNULL(ReportingTeam.IsActive, 1) = 1
LEFT JOIN dbo.Function_Master AS Functions
  ON Functions.FunctionID = ReportingTeam.FunctionID
LEFT JOIN [Employee_DB].[dbo].[Darwain_Employee_Master] AS ReportingDarwin
  ON ReportingDarwin.Employee_Id COLLATE DATABASE_DEFAULT =
    ReportingTeam.ReportingOfficer COLLATE DATABASE_DEFAULT
LEFT JOIN dbo.Employees AS OperationEmployee
  ON OperationEmployee.EmployeeID = WeightEntries.OperationSignBy
LEFT JOIN dbo.Employees AS QualityEmployee
  ON QualityEmployee.EmployeeID = WeightEntries.QualitySignBy
LEFT JOIN [Employee_DB].[dbo].[Employee_Master] AS InstrumentationMaster
  ON CAST(InstrumentationMaster.Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT =
    WeightEntries.InstrumentationBy COLLATE DATABASE_DEFAULT
LEFT JOIN [Employee_DB].[dbo].[Employee_Master] AS CreatedMaster
  ON CAST(CreatedMaster.Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT =
    WeightEntries.CrBy COLLATE DATABASE_DEFAULT
LEFT JOIN dbo.Employees AS CreatedEmployee
  ON CreatedEmployee.EmployeeID COLLATE DATABASE_DEFAULT =
    WeightEntries.CrBy COLLATE DATABASE_DEFAULT
`;

async function ensureEmployeeRecord(
  pool: sql.ConnectionPool,
  employeeId: string,
  employeeName: string | null | undefined,
  createdBy: string,
): Promise<string> {
  const result = await pool
    .request()
    .input('EmployeeID', sql.NVarChar(50), employeeId)
    .input(
      'EmployeeName',
      sql.VarChar(100),
      (employeeName?.trim() || employeeId).slice(0, 100),
    )
    .input('CrBy', sql.VarChar(20), createdBy)
    .query(`
      IF NOT EXISTS (
        SELECT 1
        FROM dbo.Employees
        WHERE EmployeeID = @EmployeeID
      )
      BEGIN
        INSERT INTO dbo.Employees (
          EmployeeID,
          EmployeeName,
          CrBy,
          CrDt,
          IsActive
        )
        VALUES (
          @EmployeeID,
          @EmployeeName,
          @CrBy,
          GETDATE(),
          1
        );
      END;

      SELECT EmployeeID
      FROM dbo.Employees
      WHERE EmployeeID = @EmployeeID;
    `);

  return (result.recordset[0]?.EmployeeID as string | undefined) ?? employeeId;
}

function formatEmployeeValidationMessage(
  employees: { FieldName: string; EmployeeID: string }[],
) {
  const formattedEmployees = employees.map(
    (employee) => `${employee.FieldName} (${employee.EmployeeID})`,
  );

  return `${formattedEmployees.join(', ')} ${
    employees.length === 1 ? 'is' : 'are'
  } not a valid active employee.`;
}

function bindEntryIdParameters(request: sql.Request, entryIds: number[]) {
  const paramNames: string[] = [];

  entryIds.forEach((entryId, index) => {
    const paramName = `EntryId${index}`;
    request.input(paramName, sql.Int, entryId);
    paramNames.push(`@${paramName}`);
  });

  return paramNames.join(', ');
}

export async function listWeightEntries(employeeCode: string) {
  const pool = await getConnection();
  await ensureWorkflowColumns(pool);
  const result = await pool
    .request()
    .input('CrBy', sql.VarChar(20), employeeCode)
    .query(`
      SELECT TOP (100)
        ${WEIGHT_ENTRY_BASE_SELECT}
      WHERE ISNULL(WeightEntries.IsActive, 1) = 1
        AND (
          WeightEntries.CrBy COLLATE DATABASE_DEFAULT = @CrBy COLLATE DATABASE_DEFAULT
          OR WeightEntries.EnteredBy COLLATE DATABASE_DEFAULT = @CrBy COLLATE DATABASE_DEFAULT
        )
      ORDER BY WeightEntries.EntryID DESC
    `);

  return result.recordset;
}

export async function listAllWeightEntries() {
  const pool = await getConnection();
  await ensureWorkflowColumns(pool);
  const result = await pool.request().query(`
    SELECT TOP (100)
      ${WEIGHT_ENTRY_BASE_SELECT}
    WHERE ISNULL(WeightEntries.IsActive, 1) = 1
    ORDER BY WeightEntries.EntryID DESC
  `);

  return result.recordset;
}

export async function listReportingApprovalEntries(
  reportingOfficerCode: string,
) {
  const pool = await getConnection();
  await ensureWorkflowColumns(pool);
  const { toleranceKg } = await getWeightToleranceConfig();
  const result = await pool
    .request()
    .input('ReportingOfficer', sql.NVarChar(50), reportingOfficerCode)
    .input('ToleranceKg', sql.Decimal(10, 2), toleranceKg)
    .query(`
      SELECT TOP (200)
        ${WEIGHT_ENTRY_BASE_SELECT}
      WHERE ISNULL(WeightEntries.IsActive, 1) = 1
        AND ReportingTeam.ReportingOfficer COLLATE DATABASE_DEFAULT =
          @ReportingOfficer COLLATE DATABASE_DEFAULT
        AND (
          NULLIF(LTRIM(RTRIM(WeightEntries.ReportingApprovalStatus)), '') IN ('Pending', 'Approved', 'Rejected')
          OR (
            NULLIF(LTRIM(RTRIM(WeightEntries.ReportingApprovalStatus)), '') IS NULL
            AND ABS(
              ISNULL(
                WeightEntries.WeightDifference,
                WeightEntries.StandardWeight - WeightEntries.ActualWeight
              )
            ) >= @ToleranceKg
          )
        )
      ORDER BY
        CASE COALESCE(NULLIF(LTRIM(RTRIM(WeightEntries.ReportingApprovalStatus)), ''), 'Pending')
          WHEN 'Pending' THEN 0
          WHEN 'Rejected' THEN 1
          WHEN 'Approved' THEN 2
          ELSE 3
        END,
        WeightEntries.EntryID DESC
    `);

  return result.recordset;
}

export async function listQualitySamples(qualityEmployeeCode: string) {
  const pool = await getConnection();
  await ensureWorkflowColumns(pool);
  const result = await pool
    .request()
    .input('QualitySignBy', sql.NVarChar(50), qualityEmployeeCode)
    .query(`
      SELECT TOP (200)
        ${WEIGHT_ENTRY_BASE_SELECT}
      WHERE ISNULL(WeightEntries.IsActive, 1) = 1
        AND WeightEntries.QualitySignBy COLLATE DATABASE_DEFAULT =
          @QualitySignBy COLLATE DATABASE_DEFAULT
      ORDER BY
        CASE COALESCE(NULLIF(LTRIM(RTRIM(WeightEntries.QualityApprovalStatus)), ''), 'Pending')
          WHEN 'Pending' THEN 0
          WHEN 'Rejected' THEN 1
          WHEN 'Approved' THEN 2
          ELSE 3
        END,
        WeightEntries.EntryID DESC
    `);

  return result.recordset;
}

export async function listInstrumentationSamples() {
  const pool = await getConnection();
  await ensureWorkflowColumns(pool);
  const result = await pool.request().query(`
    SELECT TOP (200)
      ${WEIGHT_ENTRY_BASE_SELECT}
    WHERE ISNULL(WeightEntries.IsActive, 1) = 1
      AND NULLIF(LTRIM(RTRIM(WeightEntries.InstrumentationStatus)), '') IN ('Pending', 'Rectified')
    ORDER BY
      CASE NULLIF(LTRIM(RTRIM(WeightEntries.InstrumentationStatus)), '')
        WHEN 'Pending' THEN 0
        WHEN 'Rectified' THEN 1
        ELSE 2
      END,
      WeightEntries.EntryID DESC
  `);

  return result.recordset;
}

export async function createWeightEntry(
  employeeCode: string,
  input: CreateWeightEntryInput,
) {
  const pool = await getConnection();
  await ensureWorkflowColumns(pool);
  const masterCheck = await pool
    .request()
    .input('ShiftID', sql.Int, input.shiftId)
    .input('WorkCenterID', sql.Int, input.workCenterId)
    .query(`
      SELECT ShiftID
      FROM dbo.Shifts
      WHERE ShiftID = @ShiftID AND ISNULL(IsActive, 1) = 1

      SELECT WorkCenterID
      FROM dbo.WorkCenters
      WHERE WorkCenterID = @WorkCenterID AND ISNULL(IsActive, 1) = 1
    `);
  const recordsets = masterCheck.recordsets as [
    sql.IRecordSet<{ ShiftID: number }>,
    sql.IRecordSet<{ WorkCenterID: number }>,
  ];

  if (recordsets[0].length === 0) {
    throw new ApiError(400, 'Please select a valid active shift.');
  }

  if (recordsets[1].length === 0) {
    throw new ApiError(400, 'Please select a valid active work center.');
  }

  const enteredEmployeeResult = await pool
    .request()
    .input('EnteredBy', sql.NVarChar(50), employeeCode)
    .query(`
      SELECT Employee_Code, Employee_Name
      FROM [Employee_DB].[dbo].[Employee_Master]
      WHERE CAST(Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT = @EnteredBy COLLATE DATABASE_DEFAULT
        AND Status = 1
    `);

  const enteredMasterRow = enteredEmployeeResult.recordset[0] as
    | { Employee_Code: string | number; Employee_Name: string | null }
    | undefined;

  if (!enteredMasterRow) {
    throw new ApiError(
      400,
      'Logged-in employee is not active in Employee Master.',
    );
  }

  const reportingTeamResult = await pool
    .request()
    .input('EmployeeCode', sql.NVarChar(20), employeeCode)
    .query(`
      SELECT TOP (1) ReportingOfficer
      FROM dbo.Reporting_Team_Master
      WHERE EmployeeCode COLLATE DATABASE_DEFAULT =
          @EmployeeCode COLLATE DATABASE_DEFAULT
        AND ISNULL(IsActive, 1) = 1
        AND NULLIF(LTRIM(RTRIM(ReportingOfficer)), '') IS NOT NULL
    `);

  if (reportingTeamResult.recordset.length === 0) {
    throw new ApiError(
      403,
      'Only employees added with an active reporting assignment in the Admin Portal can create weight entries.',
    );
  }

  let normalizedOperationSignBy = input.operationSignBy;

  if (
    input.operationSignBy &&
    input.operationSignBy.trim().toUpperCase() ===
      employeeCode.trim().toUpperCase()
  ) {
    normalizedOperationSignBy = await ensureEmployeeRecord(
      pool,
      employeeCode,
      enteredMasterRow.Employee_Name,
      employeeCode,
    );
  }

  let normalizedQualitySignBy = input.qualitySignBy;

  if (input.qualitySignBy) {
    const qualityRoleResult = await pool
      .request()
      .input('QualitySignBy', sql.NVarChar(50), input.qualitySignBy)
      .query(`
        SELECT TOP (1)
          CAST(Role_Auth.UserID AS nvarchar(50)) AS UserID,
          NULLIF(LTRIM(RTRIM(Employee_Master.Employee_Name)), '') AS Employee_Name
        FROM dbo.Role_Auth
        INNER JOIN dbo.Role_Master
          ON Role_Master.Role_ID = Role_Auth.Role_ID
        LEFT JOIN [Employee_DB].[dbo].[Employee_Master] AS Employee_Master
          ON CAST(Employee_Master.Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT =
            Role_Auth.UserID COLLATE DATABASE_DEFAULT
        WHERE Role_Auth.UserID COLLATE DATABASE_DEFAULT = @QualitySignBy COLLATE DATABASE_DEFAULT
          AND ISNULL(Role_Auth.IsActive, 1) = 1
          AND ISNULL(Role_Master.IsActive, 1) = 1
          AND ISNULL(Employee_Master.Status, 1) = 1
          AND ${getQualityRolePredicate('Role_Auth', 'Role_Master')}
      `);

    const qualityRow = qualityRoleResult.recordset[0] as
      | { UserID: string; Employee_Name: string | null }
      | undefined;

    if (!qualityRow) {
      throw new ApiError(
        400,
        'Quality Sign By must be an active employee with the Quality role.',
      );
    }

    normalizedQualitySignBy = await ensureEmployeeRecord(
      pool,
      qualityRow.UserID,
      qualityRow.Employee_Name,
      employeeCode,
    );
  }

  const employeeCheck = await pool
    .request()
    .input('OperationSignBy', sql.NVarChar(50), normalizedOperationSignBy)
    .input('QualitySignBy', sql.NVarChar(50), normalizedQualitySignBy)
    .query(`
      WITH EmployeeRefs AS (
        SELECT 'Operation Sign By' AS FieldName, @OperationSignBy AS EmployeeID
        WHERE @OperationSignBy IS NOT NULL
        UNION ALL
        SELECT 'Quality Sign By', @QualitySignBy
        WHERE @QualitySignBy IS NOT NULL
      )
      SELECT EmployeeRefs.FieldName, EmployeeRefs.EmployeeID
      FROM EmployeeRefs
      LEFT JOIN dbo.Employees
        ON Employees.EmployeeID = EmployeeRefs.EmployeeID
        AND ISNULL(Employees.IsActive, 1) = 1
      WHERE Employees.EmployeeID IS NULL
    `);
  const invalidEmployees = employeeCheck.recordset as {
    FieldName: string;
    EmployeeID: string;
  }[];

  if (invalidEmployees.length > 0) {
    throw new ApiError(400, formatEmployeeValidationMessage(invalidEmployees));
  }

  const { toleranceKg } = await getWeightToleranceConfig();
  const hasHighVariance =
    Math.abs(input.actualWeight - input.standardWeight) >= toleranceKg;
  const notRequiredStatus = formatNotRequiredToleranceStatus(toleranceKg);

  const result = await pool
    .request()
    .input('ShiftID', sql.Int, input.shiftId)
    .input('WorkCenterID', sql.Int, input.workCenterId)
    .input('StandardWeight', sql.Decimal(10, 2), input.standardWeight)
    .input('ActualWeight', sql.Decimal(10, 2), input.actualWeight)
    .input('ToleranceKg', sql.Decimal(10, 2), toleranceKg)
    .input('EnteredBy', sql.NVarChar(50), employeeCode)
    .input('OperationSignBy', sql.NVarChar(50), normalizedOperationSignBy)
    .input('QualitySignBy', sql.NVarChar(50), normalizedQualitySignBy)
    .input(
      'ReportingApprovalStatus',
      sql.VarChar(80),
      hasHighVariance ? 'Pending' : notRequiredStatus,
    )
    .input(
      'QualityApprovalStatus',
      sql.VarChar(20),
      normalizedQualitySignBy ? 'Pending' : null,
    )
    .input(
      'InstrumentationStatus',
      sql.VarChar(80),
      hasHighVariance ? 'Pending' : notRequiredStatus,
    )
    .input('Remark', sql.VarChar(255), input.remark)
    .input('CrBy', sql.VarChar(20), employeeCode)
    .query(`
      INSERT INTO dbo.WeightEntries (
        EntryDate,
        ShiftID,
        WorkCenterID,
        StandardWeight,
        ActualWeight,
        ToleranceKg,
        EnteredBy,
        OperationSignBy,
        QualitySignBy,
        ReportingApprovalStatus,
        QualityApprovalStatus,
        InstrumentationStatus,
        Remark,
        CrBy,
        CrDt,
        IsActive
      )
      OUTPUT INSERTED.EntryID
      VALUES (
        GETDATE(),
        @ShiftID,
        @WorkCenterID,
        @StandardWeight,
        @ActualWeight,
        @ToleranceKg,
        @EnteredBy,
        @OperationSignBy,
        @QualitySignBy,
        @ReportingApprovalStatus,
        @QualityApprovalStatus,
        @InstrumentationStatus,
        @Remark,
        @CrBy,
        GETDATE(),
        1
      )
    `);

  const entryId = result.recordset[0]?.EntryID as number | undefined;
  let emailSent = false;

  if (hasHighVariance && entryId) {
    try {
      emailSent = await sendHighVarianceWeightEntryEmail(pool, {
        entryId,
        toleranceKg,
      });
    } catch (emailError) {
      console.error(
        `[WeightEntry Mail] Exception while sending variance alert for entry #${entryId}:`,
        emailError,
      );
    }
  }

  return {
    entryId,
    instrumentationIntimated: hasHighVariance,
    toleranceKg,
    emailSent,
  };
}

export async function updateReportingApproval(
  employeeCode: string,
  input: UpdateReportingApprovalInput,
) {
  const pool = await getConnection();
  await ensureWorkflowColumns(pool);
  const normalizedRemark = input.remark?.trim() || null;

  if (input.approvalStatus === 'Rejected' && !normalizedRemark) {
    throw new ApiError(
      400,
      'Please enter a remark explaining why this entry is rejected.',
    );
  }

  const inspectRequest = pool.request();
  const idPlaceholders = bindEntryIdParameters(inspectRequest, input.entryIds);

  const inspectResult = await inspectRequest.query(`
    SELECT
      WeightEntries.EntryID,
      WeightEntries.EnteredBy,
      WeightEntries.CrBy,
      WeightEntries.QualitySignBy,
      WeightEntries.ReportingApprovalStatus,
      WeightEntries.StandardWeight,
      WeightEntries.ActualWeight,
      WeightEntries.WeightDifference,
      ReportingTeam.ReportingOfficer
    FROM dbo.WeightEntries
    LEFT JOIN dbo.Reporting_Team_Master AS ReportingTeam
      ON ReportingTeam.EmployeeCode COLLATE DATABASE_DEFAULT =
        WeightEntries.EnteredBy COLLATE DATABASE_DEFAULT
      AND ISNULL(ReportingTeam.IsActive, 1) = 1
    WHERE WeightEntries.EntryID IN (${idPlaceholders})
      AND ISNULL(WeightEntries.IsActive, 1) = 1
  `);
  const targetRows = inspectResult.recordset as ApprovalTargetRow[];

  if (targetRows.length !== input.entryIds.length) {
    throw new ApiError(404, 'No active weight entries were updated.');
  }

  const { toleranceKg } = await getWeightToleranceConfig();

  if (input.approvalStatus === 'Pending') {
    const unauthorizedSubmission = targetRows.some(
      (row) =>
        row.CrBy?.trim().toUpperCase() !== employeeCode.trim().toUpperCase() &&
        row.EnteredBy?.trim().toUpperCase() !==
          employeeCode.trim().toUpperCase(),
    );

    if (unauthorizedSubmission) {
      throw new ApiError(
        403,
        'You can only submit your own weight entries for approval.',
      );
    }

    const alreadySubmitted = targetRows.some(
      (row) =>
        row.ReportingApprovalStatus === 'Pending' ||
        row.ReportingApprovalStatus === 'Approved' ||
        row.ReportingApprovalStatus === 'Rejected',
    );

    if (alreadySubmitted) {
      throw new ApiError(
        409,
        'Rows already pending, approved, or rejected cannot be sent for approval again.',
      );
    }

    const withinTolerance = targetRows.some((row) => {
      const existingStatus = row.ReportingApprovalStatus?.trim();
      if (isNotRequiredStoredStatus(existingStatus)) {
        return true;
      }
      if (
        existingStatus === 'Pending' ||
        existingStatus === 'Approved' ||
        existingStatus === 'Rejected'
      ) {
        return false;
      }
      const diff = getNumericWeightDifference(row);
      return diff === null || Math.abs(diff) < toleranceKg;
    });

    if (withinTolerance) {
      throw new ApiError(
        400,
        `Reporting approval is not required when weight difference is below ±${toleranceKg.toFixed(2)} kg.`,
      );
    }

    const missingReportingOfficer = targetRows.some(
      (row) => !row.ReportingOfficer?.trim(),
    );

    if (missingReportingOfficer) {
      throw new ApiError(
        403,
        'An active reporting officer assignment in the Admin Portal is required before submitting entries for approval.',
      );
    }
  } else {
    const unauthorizedReview = targetRows.some(
      (row) =>
        row.ReportingOfficer?.trim().toUpperCase() !==
        employeeCode.trim().toUpperCase(),
    );

    if (unauthorizedReview) {
      throw new ApiError(
        403,
        'Only the assigned reporting officer can approve or reject these entries.',
      );
    }

    const notRequiredRow = targetRows.some((row) => {
      const existingStatus = row.ReportingApprovalStatus?.trim();
      if (isNotRequiredStoredStatus(existingStatus)) {
        return true;
      }
      if (
        existingStatus === 'Pending' ||
        existingStatus === 'Approved' ||
        existingStatus === 'Rejected'
      ) {
        return false;
      }
      const diff = getNumericWeightDifference(row);
      return diff === null || Math.abs(diff) < toleranceKg;
    });

    if (notRequiredRow) {
      throw new ApiError(
        400,
        `Reporting approval is not required for entries within the ±${toleranceKg.toFixed(2)} kg tolerance limit.`,
      );
    }
  }

  const updateRequest = pool
    .request()
    .input('ReportingApprovalStatus', sql.VarChar(20), input.approvalStatus)
    .input('ReportingApprovalRemark', sql.VarChar(500), normalizedRemark)
    .input('UpBy', sql.VarChar(20), employeeCode);
  const updatePlaceholders = bindEntryIdParameters(
    updateRequest,
    input.entryIds,
  );

  const result = await updateRequest.query(`
    UPDATE dbo.WeightEntries
    SET
      ReportingApprovalStatus = @ReportingApprovalStatus,
      ReportingApprovalRemark = COALESCE(
        @ReportingApprovalRemark,
        CASE
          WHEN @ReportingApprovalStatus = 'Pending' THEN ReportingApprovalRemark
          ELSE NULL
        END
      ),
      ReportingApprovalBy = CASE WHEN @ReportingApprovalStatus = 'Pending' THEN ReportingApprovalBy ELSE @UpBy END,
      ReportingApprovalDt = CASE WHEN @ReportingApprovalStatus = 'Pending' THEN ReportingApprovalDt ELSE GETDATE() END,
      UpBy = @UpBy,
      UpDt = GETDATE()
    WHERE EntryID IN (${updatePlaceholders})
      AND ISNULL(IsActive, 1) = 1
  `);

  if (result.rowsAffected[0] === 0) {
    throw new ApiError(404, 'No active weight entries were updated.');
  }

  if (input.approvalStatus === 'Pending') {
    const reportingTarget =
      input.reportingEmployeeCodes.length === 1
        ? [input.reportingEmployeeName, input.reportingEmployeeCodes[0]]
            .filter(Boolean)
            .join(' - ')
        : `${input.reportingEmployeeCodes.length} reporting officers`;

    return {
      message:
        input.entryIds.length === 1
          ? `Entry #${input.entryIds[0]} sent for ${input.approvalFor} approval to ${reportingTarget}.`
          : `${input.entryIds.length} entries sent to ${reportingTarget || input.sendToRole} for ${input.approvalFor} approval.`,
    };
  }

  const actionWord = input.approvalStatus.toLowerCase();
  return {
    message:
      input.entryIds.length === 1
        ? `Entry #${input.entryIds[0]} marked as ${actionWord}.`
        : `${input.entryIds.length} entries marked as ${actionWord}.`,
  };
}

export async function updateQualityApproval(
  qualityEmployeeCode: string,
  input: UpdateQualityApprovalInput,
) {
  const pool = await getConnection();
  await ensureWorkflowColumns(pool);
  const normalizedRemark = input.remark?.trim() || null;

  if (input.approvalStatus === 'Rejected' && !normalizedRemark) {
    throw new ApiError(
      400,
      'Please enter a remark explaining why this sample is rejected.',
    );
  }

  const inspectRequest = pool.request();
  const idPlaceholders = bindEntryIdParameters(inspectRequest, input.entryIds);

  const inspectResult = await inspectRequest.query(`
    SELECT
      WeightEntries.EntryID,
      WeightEntries.QualitySignBy
    FROM dbo.WeightEntries
    WHERE WeightEntries.EntryID IN (${idPlaceholders})
      AND ISNULL(WeightEntries.IsActive, 1) = 1
  `);

  const targetRows = inspectResult.recordset as Array<{
    EntryID: number;
    QualitySignBy: string | null;
  }>;

  if (targetRows.length !== input.entryIds.length) {
    throw new ApiError(404, 'One or more selected samples were not found.');
  }

  const unauthorizedSample = targetRows.some(
    (row) =>
      row.QualitySignBy?.trim().toUpperCase() !==
      qualityEmployeeCode.trim().toUpperCase(),
  );

  if (unauthorizedSample) {
    throw new ApiError(
      403,
      'You can only approve or reject samples assigned to you as Quality Sign By.',
    );
  }

  const updateRequest = pool
    .request()
    .input('QualityApprovalStatus', sql.VarChar(20), input.approvalStatus)
    .input('QualityApprovalRemark', sql.VarChar(500), normalizedRemark)
    .input('UpBy', sql.VarChar(20), qualityEmployeeCode);
  const updatePlaceholders = bindEntryIdParameters(
    updateRequest,
    input.entryIds,
  );

  const result = await updateRequest.query(`
    UPDATE dbo.WeightEntries
    SET
      QualityApprovalStatus = @QualityApprovalStatus,
      QualityApprovalRemark = @QualityApprovalRemark,
      QualityApprovalBy = @UpBy,
      QualityApprovalDt = GETDATE(),
      QualitySignTime = COALESCE(QualitySignTime, GETDATE()),
      UpBy = @UpBy,
      UpDt = GETDATE()
    WHERE EntryID IN (${updatePlaceholders})
      AND ISNULL(IsActive, 1) = 1
  `);

  if (result.rowsAffected[0] === 0) {
    throw new ApiError(404, 'No active samples were updated.');
  }

  const actionWord = input.approvalStatus.toLowerCase();
  return {
    message:
      input.entryIds.length === 1
        ? `Sample #${input.entryIds[0]} marked as ${actionWord}.`
        : `${input.entryIds.length} samples marked as ${actionWord}.`,
  };
}

export async function rectifyInstrumentationEntry(
  instrumentationEmployeeCode: string,
  input: RectifyInstrumentationInput,
) {
  const pool = await getConnection();
  await ensureWorkflowColumns(pool);

  const normalizedRemark = input.remark.trim();
  if (!normalizedRemark) {
    throw new ApiError(
      400,
      'Instrumentation remark is required before marking as rectified.',
    );
  }

  const inspectRequest = pool.request();
  const idPlaceholders = bindEntryIdParameters(inspectRequest, input.entryIds);

  const inspectResult = await inspectRequest.query(`
    SELECT
      WeightEntries.EntryID,
      WeightEntries.InstrumentationStatus
    FROM dbo.WeightEntries
    WHERE WeightEntries.EntryID IN (${idPlaceholders})
      AND ISNULL(WeightEntries.IsActive, 1) = 1
  `);

  const targetRows = inspectResult.recordset as Array<{
    EntryID: number;
    InstrumentationStatus: string | null;
  }>;

  if (targetRows.length !== input.entryIds.length) {
    throw new ApiError(404, 'One or more selected entries were not found.');
  }

  const nonFlaggedEntry = targetRows.some((row) => {
    const status = row.InstrumentationStatus?.trim();
    return status !== 'Pending' && status !== 'Rectified';
  });

  if (nonFlaggedEntry) {
    throw new ApiError(
      400,
      'Only entries flagged for Instrumentation review can be marked as rectified.',
    );
  }

  const updateRequest = pool
    .request()
    .input('InstrumentationStatus', sql.VarChar(20), 'Rectified')
    .input('InstrumentationRemark', sql.VarChar(500), normalizedRemark)
    .input('UpBy', sql.VarChar(20), instrumentationEmployeeCode);
  const updatePlaceholders = bindEntryIdParameters(
    updateRequest,
    input.entryIds,
  );

  const result = await updateRequest.query(`
    UPDATE dbo.WeightEntries
    SET
      InstrumentationStatus = @InstrumentationStatus,
      InstrumentationRemark = @InstrumentationRemark,
      InstrumentationBy = @UpBy,
      InstrumentationDt = GETDATE(),
      UpBy = @UpBy,
      UpDt = GETDATE()
    WHERE EntryID IN (${updatePlaceholders})
      AND ISNULL(IsActive, 1) = 1
  `);

  if (result.rowsAffected[0] === 0) {
    throw new ApiError(404, 'No active entries were rectified.');
  }

  return {
    message:
      input.entryIds.length === 1
        ? `Entry #${input.entryIds[0]} marked as rectified by Instrumentation.`
        : `${input.entryIds.length} entries marked as rectified by Instrumentation.`,
  };
}
