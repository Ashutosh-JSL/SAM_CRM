import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import * as sql from 'mssql';
import { authOptions } from '@/app/api/auth/[...nextauth]/options';
import { getConnection } from '@/lib/dbConnect';
import { hasRole } from '@/lib/roles';
import { readFileSync } from 'fs';
import { join } from 'path';
import { sendEmail, type EmailResponse } from '@/lib/mailer';
import { decryptPassword } from '@/lib/aesEncryption';

type AdminPortalRequest = {
  employeeId?: string;
  functionId?: string;
  reportingEmployeeCode?: string;
  reportingField?: string;
};

type AdminPortalRecord = {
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

type FunctionRecord = {
  FunctionID: number;
  FunctionName: string | null;
};

type EmployeeLookupRecord = {
  EmployeeCode: string;
  EmployeeName: string | null;
  Designation: string | null;
  Department: string | null;
};

function normalizeText(value: string | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function parseRequiredInteger(value: string | undefined, fieldName: string) {
  const parsed = Number(value);

  if (!value || !Number.isInteger(parsed)) {
    throw new Error(`${fieldName} is required.`);
  }

  return parsed;
}

function getEmployeeNameExpression() {
  return `
    COALESCE(
      NULLIF(LTRIM(RTRIM(Darwin.Full_Name)), N''),
      NULLIF(LTRIM(RTRIM(CONCAT(
        COALESCE(Darwin.First_Name + ' ', ''),
        COALESCE(Darwin.Middle_Name + ' ', ''),
        COALESCE(Darwin.Last_Name, '')
      ))), N'')
    )
  `;
}

async function ensureSession() {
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

export async function GET(req: Request) {
  try {
    const sessionCheck = await ensureSession();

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

    const sessionEmployeeCode = sessionCheck.employeeCode;

    const { searchParams } = new URL(req.url);
    const employeeId = normalizeText(searchParams.get('employeeId') ?? undefined);
    const lookupEmployeeId = normalizeText(
      searchParams.get('lookupEmployeeId') ?? undefined,
    );
    const pool = await getConnection();

    if (lookupEmployeeId) {
      const lookup = await pool
        .request()
        .input('LookupEmployeeID', sql.NVarChar(20), lookupEmployeeId)
        .query(`
          SELECT TOP (1)
            Darwin.Employee_Id AS EmployeeCode,
            ${getEmployeeNameExpression()} AS EmployeeName,
            Darwin.Designation_Name AS Designation,
            Darwin.Department_Name AS Department
          FROM [Employee_DB].[dbo].[Darwain_Employee_Master] AS Darwin
          WHERE Darwin.Employee_Id COLLATE DATABASE_DEFAULT =
            @LookupEmployeeID COLLATE DATABASE_DEFAULT
        `);
      const employee = lookup.recordset[0] as EmployeeLookupRecord | undefined;

      if (!employee) {
        return NextResponse.json(
          { success: false, message: 'Employee code was not found in Darwin employee master.' },
          { status: 404 },
        );
      }

      return NextResponse.json({ success: true, employee });
    }

    const request = pool.request();

    if (employeeId) {
      request.input('EmployeeID', sql.NVarChar(20), employeeId);
    } else {
      request.input('SessionEmployeeCode', sql.NVarChar(20), sessionEmployeeCode);
    }

    const result = await request.query(`
      SELECT ${employeeId ? 'TOP (1)' : 'TOP (100)'}
        Darwin.Employee_Id AS EmployeeCode,
        ${getEmployeeNameExpression()} AS EmployeeName,
        Darwin.Designation_Name AS Designation,
        Darwin.Department_Name AS Department,
        ReportingTeam.FunctionID,
        Functions.FunctionName,
        ReportingTeam.ReportingOfficer AS ReportingEmployeeCode,
        COALESCE(
          NULLIF(LTRIM(RTRIM(ReportingDarwin.Full_Name)), N''),
          NULLIF(LTRIM(RTRIM(CONCAT(
            COALESCE(ReportingDarwin.First_Name + ' ', ''),
            COALESCE(ReportingDarwin.Middle_Name + ' ', ''),
            COALESCE(ReportingDarwin.Last_Name, '')
          ))), N'')
        ) AS ReportingEmployeeName,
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
      const employee = employees[0] as AdminPortalRecord | undefined;

      if (!employee) {
        return NextResponse.json(
          {
            success: false,
            message: 'Employee code was not found in Darwin employee master.',
          },
          { status: 404 },
        );
      }

      return NextResponse.json({
        success: true,
        employee,
        employees: [employee],
        functions,
      });
    }

    return NextResponse.json({
      success: true,
      employees,
      functions,
    });
  } catch (error) {
    console.error('Admin Portal GET Error:', error);

    return NextResponse.json(
      { success: false, message: 'Unable to load admin portal data.' },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  try {
    const sessionCheck = await ensureSession();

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

    const sessionEmployeeCode = sessionCheck.employeeCode;

    const body = (await req.json()) as AdminPortalRequest;
    const employeeId = normalizeText(body.employeeId);
    const functionId = parseRequiredInteger(body.functionId, 'Function');
    const reportingEmployeeCode = normalizeText(
      body.reportingEmployeeCode ?? body.reportingField,
    );

    if (!employeeId) {
      return NextResponse.json(
        { success: false, message: 'Employee code is required.' },
        { status: 400 },
      );
    }

    if (!reportingEmployeeCode) {
      return NextResponse.json(
        { success: false, message: 'Reporting employee code is required.' },
        { status: 400 },
      );
    }

    const pool = await getConnection();
    const employeeCheck = await pool
      .request()
      .input('EmployeeID', sql.NVarChar(20), employeeId)
      .input('FunctionID', sql.Int, functionId)
      .input('ReportingEmployeeCode', sql.NVarChar(20), reportingEmployeeCode)
      .query(`
        SELECT TOP (1)
          Darwin.Employee_Id,
          ${getEmployeeNameExpression()} AS EmployeeName,
          Darwin.Designation_Name
        FROM [Employee_DB].[dbo].[Darwain_Employee_Master] AS Darwin
        WHERE Darwin.Employee_Id COLLATE DATABASE_DEFAULT = @EmployeeID COLLATE DATABASE_DEFAULT

        SELECT FunctionID
        FROM dbo.Function_Master
        WHERE FunctionID = @FunctionID AND ISNULL(IsActive, 1) = 1

        SELECT TOP (1)
          Darwin.Employee_Id,
          ${getEmployeeNameExpression()} AS EmployeeName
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
      return NextResponse.json(
        {
          success: false,
          message: 'Employee code was not found in Darwin employee master.',
        },
        { status: 400 },
      );
    }

    if ((checkRecordsets[1] ?? []).length === 0) {
      return NextResponse.json(
        { success: false, message: 'Please select a valid active function.' },
        { status: 400 },
      );
    }

    if ((checkRecordsets[2] ?? []).length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: 'Reporting employee code was not found in Darwin employee master.',
        },
        { status: 400 },
      );
    }

    const result = await pool
      .request()
      .input('EmployeeID', sql.NVarChar(20), employeeId)
      .input('FunctionID', sql.Int, functionId)
      .input('FirstName', sql.VarChar(150), normalizeText(employee.EmployeeName ?? '') ?? employeeId)
      .input('Designation', sql.VarChar(50), normalizeText(employee.Designation_Name ?? ''))
      .input('ReportingEmployeeCode', sql.VarChar(150), reportingEmployeeCode)
      .input('UserID', sql.NVarChar(20), sessionEmployeeCode)
      .query(`
        MERGE dbo.Reporting_Team_Master AS Target
        USING (SELECT @EmployeeID AS EmployeeCode) AS Source
          ON Target.EmployeeCode = Source.EmployeeCode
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

    // Send email notification after successful save
    let emailMessage = '';
    try {
      const emailResult = await sendReportingOfficerEmail({
        employeeId: employeeId!,
        functionId,
        reportingEmployeeCode,
        updatedByEmployeeCode: sessionEmployeeCode ?? '',
      });

      if (!emailResult.success) {
        console.error('Admin Portal Email Failed:', emailResult.error?.message);
        // Add email failure info to response message
        if (emailResult.error?.message) {
          emailMessage = `Reporting field saved, but email failed: ${emailResult.error.message}`;
        } else {
          emailMessage = 'Reporting field saved, but email failed. Check server logs for details.';
        }
      } else {
        console.log('Admin Portal Email Sent:', emailResult.recipients.to.join(', '));
        emailMessage = 'Reporting field saved successfully. Email notification sent to ' + emailResult.recipients.to.join(', ');
      }
    } catch (emailError) {
      console.error('Admin Portal Email Error (exception):', emailError);
      emailMessage = 'Reporting field saved, but email failed with error: ' + (emailError instanceof Error ? emailError.message : String(emailError));
    }

    return NextResponse.json({
      success: true,
      message: emailMessage || 'Reporting field saved successfully.',
      item: savedRecord,
      emailSent: !!emailMessage?.includes('Email notification sent'),
    });
  } catch (error) {
    console.error('Admin Portal POST Error:', error);

    if (error instanceof Error && error.message.endsWith('is required.')) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { success: false, message: 'Unable to save reporting field.' },
      { status: 500 },
    );
  }
}

/**
 * Render the email template with provided data
 */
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
  // Use process.cwd() for the template path to work in both development and production
  const templatePath = join(process.cwd(), 'lib', 'templates', 'reporting-officer-change.html');
  let template = readFileSync(templatePath, 'utf-8');

  // Replace placeholders with actual values
  const replacements: Record<string, string> = {
    '{employeeCode}': data.employeeCode,
    '{employeeName}': data.employeeName || '-',
    '{designation}': data.designation || '-',
    '{department}': data.department || '-',
    '{functionName}': data.functionName || '-',
    '{reportingEmployeeCode}': data.reportingEmployeeCode,
    '{reportingEmployeeName}': data.reportingEmployeeName || '-',
    '{updatedByName}': data.updatedByName || '-',
    '{updatedByEmployeeCode}': data.updatedByEmployeeCode,
    '{updatedAt}': data.updatedAt,
    '{decryptedPassword}': data.decryptedPassword,
    '{employeeEmail}': data.employeeEmail,
    '{year}': new Date().getFullYear().toString(),
  };

  Object.entries(replacements).forEach(([key, value]) => {
    template = template.replace(key, value);
  });

  return template;
}

/**
 * Send email notification when reporting officer is updated
 */
async function sendReportingOfficerEmail(data: {
  employeeId: string;
  functionId: number;
  reportingEmployeeCode: string;
  updatedByEmployeeCode: string;
}): Promise<EmailResponse> {
  const pool = await getConnection();

  // Fetch employee details for email content (including password and email)
  const result = await pool
    .request()
    .input('EmployeeID', sql.NVarChar(20), data.employeeId)
    .input('FunctionID', sql.Int, data.functionId)
    .query(`
      SELECT
        CAST(EmployeeMaster.Employee_Code AS nvarchar(20)) AS EmployeeCode,
        COALESCE(
          NULLIF(LTRIM(RTRIM(Darwain.Full_Name)), N''),
          NULLIF(LTRIM(RTRIM(CONCAT(
            COALESCE(Darwain.First_Name + ' ', ''),
            COALESCE(Darwain.Middle_Name + ' ', ''),
            COALESCE(Darwain.Last_Name, '')
          ))), N'')
        ) AS EmployeeName,
        Darwain.Designation_Name AS Designation,
        Darwain.Department_Name AS Department,
        Functions.FunctionName,
        EmployeeMaster.E_MAIL AS EmployeeEmail,
        EmployeeMaster.Emp_Pwd AS EncryptedPassword
      FROM [Employee_DB].[dbo].[Employee_Master] AS EmployeeMaster
      LEFT JOIN [Employee_DB].[dbo].[Darwain_Employee_Master] AS Darwain
        ON CAST(EmployeeMaster.Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT = Darwain.Employee_Id COLLATE DATABASE_DEFAULT
      LEFT JOIN dbo.Reporting_Team_Master AS ReportingTeam
        ON ReportingTeam.EmployeeCode COLLATE DATABASE_DEFAULT = CAST(EmployeeMaster.Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT
        AND ISNULL(ReportingTeam.IsActive, 1) = 1
      LEFT JOIN dbo.Function_Master AS Functions
        ON Functions.FunctionID = ReportingTeam.FunctionID
      WHERE EmployeeMaster.Employee_Code COLLATE DATABASE_DEFAULT = @EmployeeID COLLATE DATABASE_DEFAULT
        AND EmployeeMaster.Status = 1
    `);

  const employee = result.recordset[0] as {
    EmployeeCode: string;
    EmployeeName: string | null;
    Designation: string | null;
    Department: string | null;
    FunctionName: string | null;
    EmployeeEmail: string | undefined;
    EncryptedPassword: string | null;
  } | undefined;

  if (!employee) {
    throw new Error('Employee not found for email notification');
  }

  // Decrypt password
  const decryptedPassword = decryptPassword(employee.EncryptedPassword || '');

  // Fetch reporting employee details (including email)
  const reportingResult = await pool
    .request()
    .input('ReportingEmployeeID', sql.NVarChar(20), data.reportingEmployeeCode)
    .query(`
      SELECT TOP (1)
        COALESCE(
          NULLIF(LTRIM(RTRIM(Darwain.Full_Name)), N''),
          NULLIF(LTRIM(RTRIM(CONCAT(
            COALESCE(Darwain.First_Name + ' ', ''),
            COALESCE(Darwain.Middle_Name + ' ', ''),
            COALESCE(Darwain.Last_Name, '')
          ))), N'')
        ) AS EmployeeName,
        EmployeeMaster.E_MAIL AS EmployeeEmail
      FROM [Employee_DB].[dbo].[Employee_Master] AS EmployeeMaster
      LEFT JOIN [Employee_DB].[dbo].[Darwain_Employee_Master] AS Darwain
        ON CAST(EmployeeMaster.Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT = Darwain.Employee_Id COLLATE DATABASE_DEFAULT
      WHERE EmployeeMaster.Employee_Code COLLATE DATABASE_DEFAULT = @ReportingEmployeeID COLLATE DATABASE_DEFAULT
        AND EmployeeMaster.Status = 1
    `);

  const reportingEmployee = reportingResult.recordset[0] as {
    EmployeeName: string | null;
    EmployeeEmail: string | undefined;
  } | undefined;

  // Fetch updated by employee name and email
  const updaterResult = await pool
    .request()
    .input('UpdaterID', sql.NVarChar(20), data.updatedByEmployeeCode)
    .query(`
      SELECT TOP (1)
        COALESCE(
          NULLIF(LTRIM(RTRIM(Darwain.Full_Name)), N''),
          NULLIF(LTRIM(RTRIM(CONCAT(
            COALESCE(Darwain.First_Name + ' ', ''),
            COALESCE(Darwain.Middle_Name + ' ', ''),
            COALESCE(Darwain.Last_Name, '')
          ))), N'')
        ) AS EmployeeName,
        CAST(EmployeeMaster.Employee_Code AS nvarchar(20)) AS EmployeeCode,
        EmployeeMaster.E_MAIL AS EmployeeEmail
      FROM [Employee_DB].[dbo].[Employee_Master] AS EmployeeMaster
      LEFT JOIN [Employee_DB].[dbo].[Darwain_Employee_Master] AS Darwain
        ON CAST(EmployeeMaster.Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT = Darwain.Employee_Id COLLATE DATABASE_DEFAULT
      WHERE EmployeeMaster.Employee_Code COLLATE DATABASE_DEFAULT = @UpdaterID COLLATE DATABASE_DEFAULT
        AND EmployeeMaster.Status = 1
    `);

  const updater = updaterResult.recordset[0] as {
    EmployeeName: string | null;
    EmployeeCode: string;
    EmployeeEmail: string | undefined;
  } | undefined;

  // Get current timestamp
  const updatedAt = new Date().toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  // Validate that the employee email exists
  const employeeEmailRaw: string | undefined = normalizeText(employee.EmployeeEmail);
  if (!employeeEmailRaw) {
    throw new Error('Employee email address not found in Employee Master.');
  }
  const employeeEmail = employeeEmailRaw;

  // Render email template with decrypted password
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
    decryptedPassword: decryptPassword(employee.EncryptedPassword ?? '') ?? 'N/A',
    employeeEmail,
  });

  // Get recipient email (employee's work email)
  const toEmail = employeeEmail;

  // Get CC email (reporting manager's email if available)
  const reportingEmployeeEmailRaw: string | undefined = normalizeText(reportingEmployee?.EmployeeEmail);
  const ccEmail = reportingEmployeeEmailRaw ?? '';

  // Log payload before sending email
  console.log('[Admin Portal] Email Payload:', {
    subject: `Reporting Officer Updated - ${employee.EmployeeName} (${employee.EmployeeCode})`,
    toEmail,
    ccEmail: ccEmail || 'N/A',
    bccEmail: 'ashutosh.agrawal@jindalstainless.com',
    bodyLength: emailBody.length,
  });

  // Send email using mailer.ts
  return await sendEmail({
    subject: `Reporting Officer Updated - ${employee.EmployeeName} (${employee.EmployeeCode})`,
    emailBody,
    toEmail,
    ccEmail: ccEmail || undefined,
    bccEmail: 'ashutosh.agrawal@jindalstainless.com',
  });
}

