import { readFileSync } from 'fs';
import { join } from 'path';
import * as sql from 'mssql';
import { decryptPassword } from '@/lib/aesEncryption';
import { getConnection } from '@/lib/dbConnect';
import { sendEmail, type EmailResponse } from '@/lib/mailer';
import { ApiError } from '@/lib/server/errors';
import {
  escapeHtml,
  getDarwinFullNameExpression,
} from '@/lib/server/sqlFragments';

export type AdminPortalRecord = {
  EmployeeCode: string;
  EmployeeName: string | null;
  Designation: string | null;
  Department: string | null;
  FunctionID: number | null;
  FunctionName: string | null;
  ReportingEmployeeCode: string | null;
  ReportingEmployeeName: string | null;
  ReportingField: string | null;
  UpdatedBy: string | null;
  UpdatedDate: string | null;
};

export type FunctionRecord = {
  FunctionID: number;
  FunctionName: string | null;
};

export type EmployeeLookupRecord = {
  EmployeeCode: string;
  EmployeeName: string | null;
  Designation: string | null;
  Department: string | null;
};

const REPORTING_ADMIN_BCC_EMAIL = 'ashutosh.agrawal@jindalstainless.com';

function renderReportingOfficerEmailTemplate(data: {
  employeeCode: string;
  employeeName: string | null;
  designation: string | null;
  department: string | null;
  functionName: string | null;
  reportingEmployeeCode: string;
  reportingEmployeeName: string | null;
  updatedByName: string | null;
  updatedByEmployeeCode: string;
  updatedAt: string;
  decryptedPassword: string;
  employeeEmail: string;
}): string {
  const templatePath = join(
    process.cwd(),
    'lib',
    'templates',
    'reporting-officer-change.html',
  );
  let template = readFileSync(templatePath, 'utf-8');

  const replacements: Record<string, string> = {
    '{employeeCode}': escapeHtml(data.employeeCode),
    '{employeeName}': escapeHtml(data.employeeName || '-'),
    '{designation}': escapeHtml(data.designation || '-'),
    '{department}': escapeHtml(data.department || '-'),
    '{functionName}': escapeHtml(data.functionName || '-'),
    '{reportingEmployeeCode}': escapeHtml(data.reportingEmployeeCode),
    '{reportingEmployeeName}': escapeHtml(data.reportingEmployeeName || '-'),
    '{updatedByName}': escapeHtml(data.updatedByName || '-'),
    '{updatedByEmployeeCode}': escapeHtml(data.updatedByEmployeeCode),
    '{updatedAt}': escapeHtml(data.updatedAt),
    '{decryptedPassword}': escapeHtml(data.decryptedPassword),
    '{employeeEmail}': escapeHtml(data.employeeEmail),
    '{year}': String(new Date().getFullYear()),
  };

  Object.entries(replacements).forEach(([key, value]) => {
    template = template.replaceAll(key, value);
  });

  return template;
}

async function sendReportingOfficerEmail(data: {
  employeeId: string;
  functionId: number;
  reportingEmployeeCode: string;
  updatedByEmployeeCode: string;
}): Promise<EmailResponse> {
  const pool = await getConnection();

  const result = await pool
    .request()
    .input('EmployeeID', sql.NVarChar(20), data.employeeId)
    .input('FunctionID', sql.Int, data.functionId)
    .query(`
      SELECT
        CAST(EmployeeMaster.Employee_Code AS nvarchar(20)) AS EmployeeCode,
        ${getDarwinFullNameExpression('Darwain')} AS EmployeeName,
        Darwain.Designation_Name AS Designation,
        Darwain.Department_Name AS Department,
        Functions.FunctionName,
        Darwain.[Company_Email_Id] AS EmployeeEmail,
        EmployeeMaster.Emp_Pwd AS EncryptedPassword
      FROM [Employee_DB].[dbo].[Employee_Master] AS EmployeeMaster
      LEFT JOIN [Employee_DB].[dbo].[Darwain_Employee_Master] AS Darwain
        ON CAST(EmployeeMaster.Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT =
          Darwain.Employee_Id COLLATE DATABASE_DEFAULT
      LEFT JOIN dbo.Reporting_Team_Master AS ReportingTeam
        ON ReportingTeam.EmployeeCode COLLATE DATABASE_DEFAULT =
          CAST(EmployeeMaster.Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT
        AND ISNULL(ReportingTeam.IsActive, 1) = 1
      LEFT JOIN dbo.Function_Master AS Functions
        ON Functions.FunctionID = ReportingTeam.FunctionID
      WHERE EmployeeMaster.Employee_Code COLLATE DATABASE_DEFAULT = @EmployeeID COLLATE DATABASE_DEFAULT
        AND EmployeeMaster.Status = 1
    `);

  const employee = result.recordset[0] as
    | {
        EmployeeCode: string;
        EmployeeName: string | null;
        Designation: string | null;
        Department: string | null;
        FunctionName: string | null;
        EmployeeEmail: string | undefined;
        EncryptedPassword: string | null;
      }
    | undefined;

  if (!employee) {
    throw new Error('Employee not found for email notification');
  }

  const decryptedPassword = decryptPassword(employee.EncryptedPassword || '');

  const reportingResult = await pool
    .request()
    .input('ReportingEmployeeID', sql.NVarChar(20), data.reportingEmployeeCode)
    .query(`
      SELECT TOP (1)
        ${getDarwinFullNameExpression('Darwain')} AS EmployeeName,
        EmployeeMaster.E_MAIL AS EmployeeEmail
      FROM [Employee_DB].[dbo].[Employee_Master] AS EmployeeMaster
      LEFT JOIN [Employee_DB].[dbo].[Darwain_Employee_Master] AS Darwain
        ON CAST(EmployeeMaster.Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT =
          Darwain.Employee_Id COLLATE DATABASE_DEFAULT
      WHERE EmployeeMaster.Employee_Code COLLATE DATABASE_DEFAULT = @ReportingEmployeeID COLLATE DATABASE_DEFAULT
        AND EmployeeMaster.Status = 1
    `);

  const reportingEmployee = reportingResult.recordset[0] as
    | { EmployeeName: string | null; EmployeeEmail: string | undefined }
    | undefined;

  const updaterResult = await pool
    .request()
    .input('UpdaterID', sql.NVarChar(20), data.updatedByEmployeeCode)
    .query(`
      SELECT TOP (1)
        ${getDarwinFullNameExpression('Darwain')} AS EmployeeName,
        CAST(EmployeeMaster.Employee_Code AS nvarchar(20)) AS EmployeeCode,
        EmployeeMaster.E_MAIL AS EmployeeEmail
      FROM [Employee_DB].[dbo].[Employee_Master] AS EmployeeMaster
      LEFT JOIN [Employee_DB].[dbo].[Darwain_Employee_Master] AS Darwain
        ON CAST(EmployeeMaster.Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT =
          Darwain.Employee_Id COLLATE DATABASE_DEFAULT
      WHERE EmployeeMaster.Employee_Code COLLATE DATABASE_DEFAULT = @UpdaterID COLLATE DATABASE_DEFAULT
        AND EmployeeMaster.Status = 1
    `);

  const updater = updaterResult.recordset[0] as
    | {
        EmployeeName: string | null;
        EmployeeCode: string;
        EmployeeEmail: string | undefined;
      }
    | undefined;

  const employeeEmail = employee.EmployeeEmail?.trim();

  if (!employeeEmail) {
    throw new Error('Employee email address not found in Employee Master.');
  }

  const updatedAt = new Date().toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const emailBody = renderReportingOfficerEmailTemplate({
    employeeCode: employee.EmployeeCode,
    employeeName: employee.EmployeeName,
    designation: employee.Designation,
    department: employee.Department,
    functionName: employee.FunctionName,
    reportingEmployeeCode: data.reportingEmployeeCode,
    reportingEmployeeName: reportingEmployee?.EmployeeName ?? null,
    updatedByName: updater?.EmployeeName ?? null,
    updatedByEmployeeCode: updater?.EmployeeCode ?? data.updatedByEmployeeCode,
    updatedAt,
    decryptedPassword: decryptedPassword ?? 'N/A',
    employeeEmail,
  });

  const ccEmail = reportingEmployee?.EmployeeEmail?.trim() ?? '';

  return sendEmail({
    subject: `Reporting Officer Updated - ${employee.EmployeeName} (${employee.EmployeeCode})`,
    emailBody,
    toEmail: employeeEmail,
    ccEmail: ccEmail || undefined,
    bccEmail: REPORTING_ADMIN_BCC_EMAIL,
  });
}

export async function lookupDarwinEmployee(lookupEmployeeId: string) {
  const pool = await getConnection();
  const lookup = await pool
    .request()
    .input('LookupEmployeeID', sql.NVarChar(20), lookupEmployeeId)
    .query(`
      SELECT TOP (1)
        Darwin.Employee_Id AS EmployeeCode,
        ${getDarwinFullNameExpression('Darwin')} AS EmployeeName,
        Darwin.Designation_Name AS Designation,
        Darwin.Department_Name AS Department
      FROM [Employee_DB].[dbo].[Darwain_Employee_Master] AS Darwin
      WHERE Darwin.Employee_Id COLLATE DATABASE_DEFAULT =
        @LookupEmployeeID COLLATE DATABASE_DEFAULT
    `);

  const employee = lookup.recordset[0] as EmployeeLookupRecord | undefined;

  if (!employee) {
    throw new ApiError(
      404,
      'Employee code was not found in Darwin employee master.',
    );
  }

  return employee;
}

export async function getAdminPortalData(
  sessionEmployeeCode: string,
  employeeId: string | null,
) {
  const pool = await getConnection();
  const request = pool.request();

  if (employeeId) {
    request.input('EmployeeID', sql.NVarChar(20), employeeId);
  } else {
    request.input(
      'SessionEmployeeCode',
      sql.NVarChar(20),
      sessionEmployeeCode,
    );
  }

  const result = await request.query(`
    SELECT ${employeeId ? 'TOP (1)' : 'TOP (100)'}
      Darwin.Employee_Id AS EmployeeCode,
      ${getDarwinFullNameExpression('Darwin')} AS EmployeeName,
      Darwin.Designation_Name AS Designation,
      Darwin.Department_Name AS Department,
      ReportingTeam.FunctionID,
      Functions.FunctionName,
      ReportingTeam.ReportingOfficer AS ReportingEmployeeCode,
      ${getDarwinFullNameExpression('ReportingDarwin')} AS ReportingEmployeeName,
      ReportingTeam.ReportingOfficer AS ReportingField,
      COALESCE(ReportingTeam.UpBy, ReportingTeam.CrBy) AS UpdatedBy,
      CONVERT(varchar(19), COALESCE(ReportingTeam.UpDt, ReportingTeam.CrDt), 120) AS UpdatedDate
    FROM [Employee_DB].[dbo].[Darwain_Employee_Master] AS Darwin
    LEFT JOIN dbo.Reporting_Team_Master AS ReportingTeam
      ON ReportingTeam.EmployeeCode COLLATE DATABASE_DEFAULT =
        Darwin.Employee_Id COLLATE DATABASE_DEFAULT
      AND ISNULL(ReportingTeam.IsActive, 1) = 1
    LEFT JOIN dbo.Function_Master AS Functions
      ON Functions.FunctionID = ReportingTeam.FunctionID
    LEFT JOIN [Employee_DB].[dbo].[Darwain_Employee_Master] AS ReportingDarwin
      ON ReportingDarwin.Employee_Id COLLATE DATABASE_DEFAULT =
        ReportingTeam.ReportingOfficer COLLATE DATABASE_DEFAULT
    WHERE Darwin.Employee_Id IS NOT NULL
      ${employeeId ? 'AND Darwin.Employee_Id COLLATE DATABASE_DEFAULT = @EmployeeID COLLATE DATABASE_DEFAULT' : ''}
      ${
        employeeId
          ? ''
          : `AND ReportingTeam.EmployeeCode IS NOT NULL
      AND COALESCE(ReportingTeam.UpBy, ReportingTeam.CrBy) COLLATE DATABASE_DEFAULT =
        @SessionEmployeeCode COLLATE DATABASE_DEFAULT`
      }
    ORDER BY COALESCE(ReportingTeam.UpDt, ReportingTeam.CrDt) DESC,
      Darwin.Employee_Id

    SELECT FunctionID, FunctionName
    FROM dbo.Function_Master
    WHERE ISNULL(IsActive, 1) = 1
    ORDER BY FunctionName
  `);
  const recordsets = result.recordsets as [
    sql.IRecordSet<AdminPortalRecord>,
    sql.IRecordSet<FunctionRecord>,
  ];
  const employees = recordsets[0] ?? [];
  const functions = recordsets[1] ?? [];

  if (employeeId) {
    const employee = employees[0];

    if (!employee) {
      throw new ApiError(
        404,
        'Employee code was not found in Darwin employee master.',
      );
    }

    return {
      employee,
      employees: [employee],
      functions,
    };
  }

  return {
    employees,
    functions,
  };
}

export async function saveReportingOfficer(
  sessionEmployeeCode: string,
  input: {
    employeeId: string;
    functionId: number;
    reportingEmployeeCode: string;
  },
) {
  if (
    input.employeeId.trim().toUpperCase() ===
    input.reportingEmployeeCode.trim().toUpperCase()
  ) {
    throw new ApiError(
      400,
      'An employee cannot be assigned as their own reporting officer.',
    );
  }

  const pool = await getConnection();
  const employeeCheck = await pool
    .request()
    .input('EmployeeID', sql.NVarChar(20), input.employeeId)
    .input('FunctionID', sql.Int, input.functionId)
    .input('ReportingEmployeeCode', sql.NVarChar(20), input.reportingEmployeeCode)
    .query(`
      SELECT TOP (1)
        Darwin.Employee_Id,
        ${getDarwinFullNameExpression('Darwin')} AS EmployeeName,
        Darwin.Designation_Name
      FROM [Employee_DB].[dbo].[Darwain_Employee_Master] AS Darwin
      WHERE Darwin.Employee_Id COLLATE DATABASE_DEFAULT = @EmployeeID COLLATE DATABASE_DEFAULT

      SELECT FunctionID
      FROM dbo.Function_Master
      WHERE FunctionID = @FunctionID AND ISNULL(IsActive, 1) = 1

      SELECT TOP (1)
        Darwin.Employee_Id,
        ${getDarwinFullNameExpression('Darwin')} AS EmployeeName
      FROM [Employee_DB].[dbo].[Darwain_Employee_Master] AS Darwin
      WHERE Darwin.Employee_Id COLLATE DATABASE_DEFAULT =
        @ReportingEmployeeCode COLLATE DATABASE_DEFAULT
    `);
  const checkRecordsets = employeeCheck.recordsets as [
    sql.IRecordSet<{
      Employee_Id: string;
      EmployeeName: string | null;
      Designation_Name: string | null;
    }>,
    sql.IRecordSet<{ FunctionID: number }>,
    sql.IRecordSet<{ Employee_Id: string; EmployeeName: string | null }>,
  ];
  const employee = checkRecordsets[0]?.[0];

  if (!employee) {
    throw new ApiError(
      400,
      'Employee code was not found in Darwin employee master.',
    );
  }

  if ((checkRecordsets[1] ?? []).length === 0) {
    throw new ApiError(400, 'Please select a valid active function.');
  }

  if ((checkRecordsets[2] ?? []).length === 0) {
    throw new ApiError(
      400,
      'Reporting employee code was not found in Darwin employee master.',
    );
  }

  const firstName = (
    employee.EmployeeName?.trim() || input.employeeId
  ).slice(0, 150);
  const designation = employee.Designation_Name?.trim()
    ? employee.Designation_Name.trim().slice(0, 50)
    : null;

  const result = await pool
    .request()
    .input('EmployeeID', sql.NVarChar(20), input.employeeId)
    .input('FunctionID', sql.Int, input.functionId)
    .input('FirstName', sql.VarChar(150), firstName)
    .input('Designation', sql.VarChar(50), designation)
    .input('ReportingEmployeeCode', sql.VarChar(150), input.reportingEmployeeCode)
    .input('UserID', sql.NVarChar(20), sessionEmployeeCode)
    .query(`
      MERGE dbo.Reporting_Team_Master AS Target
      USING (SELECT @EmployeeID AS EmployeeCode) AS Source
        ON Target.EmployeeCode COLLATE DATABASE_DEFAULT =
          Source.EmployeeCode COLLATE DATABASE_DEFAULT
      WHEN MATCHED THEN
        UPDATE SET
          FunctionID = @FunctionID,
          FirstName = @FirstName,
          Designation = @Designation,
          ReportingOfficer = @ReportingEmployeeCode,
          UpBy = @UserID,
          UpDt = GETDATE(),
          IsActive = 1
      WHEN NOT MATCHED THEN
        INSERT (
          FunctionID,
          EmployeeCode,
          FirstName,
          Designation,
          ReportingOfficer,
          CrBy,
          CrDt,
          IsActive
        )
        VALUES (
          @FunctionID,
          @EmployeeID,
          @FirstName,
          @Designation,
          @ReportingEmployeeCode,
          @UserID,
          GETDATE(),
          1
        )
      OUTPUT INSERTED.EmployeeCode, INSERTED.ReportingOfficer;
    `);

  const savedRecord = result.recordset[0];

  let emailMessage = '';
  try {
    const emailResult = await sendReportingOfficerEmail({
      employeeId: input.employeeId,
      functionId: input.functionId,
      reportingEmployeeCode: input.reportingEmployeeCode,
      updatedByEmployeeCode: sessionEmployeeCode,
    });

    if (!emailResult.success) {
      console.error('Admin Portal Email Failed:', emailResult.error?.message);
      emailMessage = emailResult.error?.message
        ? `Reporting field saved, but email failed: ${emailResult.error.message}`
        : 'Reporting field saved, but email failed. Check server logs for details.';
    } else {
      emailMessage = `Reporting field saved successfully. Email notification sent to ${emailResult.recipients.to.join(', ')}`;
    }
  } catch (emailError) {
    console.error('Admin Portal Email Error (exception):', emailError);
    emailMessage = `Reporting field saved, but email failed with error: ${
      emailError instanceof Error ? emailError.message : String(emailError)
    }`;
  }

  return {
    message: emailMessage || 'Reporting field saved successfully.',
    item: savedRecord,
    emailSent: emailMessage.includes('Email notification sent'),
  };
}

export async function deactivateReportingOfficer(
  sessionEmployeeCode: string,
  employeeId: string,
) {
  const pool = await getConnection();
  const result = await pool
    .request()
    .input('EmployeeID', sql.NVarChar(20), employeeId)
    .input('UserID', sql.NVarChar(20), sessionEmployeeCode)
    .query(`
      UPDATE dbo.Reporting_Team_Master
      SET IsActive = 0,
          UpBy = @UserID,
          UpDt = GETDATE()
      OUTPUT INSERTED.EmployeeCode
      WHERE EmployeeCode COLLATE DATABASE_DEFAULT = @EmployeeID COLLATE DATABASE_DEFAULT
        AND ISNULL(IsActive, 1) = 1
    `);

  if (result.recordset.length === 0) {
    throw new ApiError(
      404,
      'Active reporting assignment was not found for this employee.',
    );
  }

  return {
    message: `Reporting assignment for ${employeeId} has been deactivated.`,
    employeeCode: result.recordset[0].EmployeeCode as string,
  };
}
