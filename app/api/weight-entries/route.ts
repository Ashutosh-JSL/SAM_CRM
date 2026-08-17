import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import * as sql from 'mssql';
import { authOptions } from '@/app/api/auth/[...nextauth]/options';
import { getConnection } from '@/lib/dbConnect';

type WeightEntryRequest = {
  entryDate?: string;
  shiftId?: string;
  workCenterId?: string;
  standardWeight?: string;
  actualWeight?: string;
  operationSignBy?: string;
  qualitySignBy?: string;
  remark?: string;
};

function parseRequiredNumber(value: string | undefined, fieldName: string) {
  const parsed = Number(value);

  if (!value || !Number.isFinite(parsed)) {
    throw new Error(`${fieldName} is required.`);
  }

  return parsed;
}

function emptyToNull(value: string | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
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

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    const sessionEmployeeCode = session?.user.employeeCode || session?.user.id;

    if (!sessionEmployeeCode) {
      return NextResponse.json(
        { success: false, message: 'Please sign in again.' },
        { status: 401 },
      );
    }

    const pool = await getConnection();
    const result = await pool
      .request()
      .input('CrBy', sql.VarChar(20), sessionEmployeeCode)
      .query(`
      SELECT TOP (100)
        WeightEntries.EntryID,
        CONVERT(varchar(10), WeightEntries.EntryDate, 120) AS EntryDate,
        Shifts.ShiftName,
        WorkCenters.WorkCenterName,
        WeightEntries.StandardWeight,
        WeightEntries.ActualWeight,
        WeightEntries.WeightDifference,
        WeightEntries.EnteredBy,
        EnteredEmployee.EmployeeName AS EnteredByName,
        DarwainEntered.Department_Name AS DepartmentName,
        ReportingTeam.ReportingOfficer AS ReportingEmployeeCode,
        COALESCE(
          NULLIF(LTRIM(RTRIM(ReportingDarwin.Full_Name)), N''),
          NULLIF(LTRIM(RTRIM(CONCAT(
            COALESCE(ReportingDarwin.First_Name + ' ', ''),
            COALESCE(ReportingDarwin.Middle_Name + ' ', ''),
            COALESCE(ReportingDarwin.Last_Name, '')
          ))), N'')
        ) AS ReportingName,
        WeightEntries.OperationSignBy,
        OperationEmployee.EmployeeName AS OperationSignByName,
        WeightEntries.QualitySignBy,
        QualityEmployee.EmployeeName AS QualitySignByName,
        WeightEntries.Remark,
        WeightEntries.CrBy,
        WeightEntries.CrDt,
        WeightEntries.ReportingApprovalStatus,
        WeightEntries.ReportingApprovalBy,
        WeightEntries.ReportingApprovalDt
      FROM dbo.WeightEntries
      LEFT JOIN dbo.Shifts
        ON Shifts.ShiftID = WeightEntries.ShiftID
      LEFT JOIN dbo.WorkCenters
        ON WorkCenters.WorkCenterID = WeightEntries.WorkCenterID
      LEFT JOIN dbo.Employees AS EnteredEmployee
        ON EnteredEmployee.EmployeeID = WeightEntries.EnteredBy
      LEFT JOIN [Employee_DB].[dbo].[Darwain_Employee_Master] AS DarwainEntered
        ON DarwainEntered.Employee_Id COLLATE DATABASE_DEFAULT = WeightEntries.EnteredBy COLLATE DATABASE_DEFAULT
      LEFT JOIN dbo.Reporting_Team_Master AS ReportingTeam
        ON ReportingTeam.EmployeeCode COLLATE DATABASE_DEFAULT = WeightEntries.EnteredBy COLLATE DATABASE_DEFAULT
        AND ISNULL(ReportingTeam.IsActive, 1) = 1
      LEFT JOIN [Employee_DB].[dbo].[Darwain_Employee_Master] AS ReportingDarwin
        ON ReportingDarwin.Employee_Id COLLATE DATABASE_DEFAULT =
          ReportingTeam.ReportingOfficer COLLATE DATABASE_DEFAULT
      LEFT JOIN dbo.Employees AS OperationEmployee
        ON OperationEmployee.EmployeeID = WeightEntries.OperationSignBy
      LEFT JOIN dbo.Employees AS QualityEmployee
        ON QualityEmployee.EmployeeID = WeightEntries.QualitySignBy
      WHERE ISNULL(WeightEntries.IsActive, 1) = 1
        AND (
          WeightEntries.CrBy = @CrBy
          OR ReportingTeam.ReportingOfficer COLLATE DATABASE_DEFAULT =
            @CrBy COLLATE DATABASE_DEFAULT
        )
      ORDER BY WeightEntries.EntryID DESC
    `);

    return NextResponse.json({
      success: true,
      entries: result.recordset,
    });
  } catch (error) {
    console.error('Weight Entry GET Error:', error);

    return NextResponse.json(
      { success: false, message: 'Unable to load weight entries.' },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    const sessionEmployeeCode = session?.user.employeeCode || session?.user.id;

    if (!sessionEmployeeCode) {
      return NextResponse.json(
        { success: false, message: 'Please sign in again.' },
        { status: 401 },
      );
    }

    const body = (await req.json()) as WeightEntryRequest;
    const entryDate = emptyToNull(body.entryDate);
    const shiftId = parseRequiredNumber(body.shiftId, 'Shift ID');
    const workCenterId = parseRequiredNumber(
      body.workCenterId,
      'Work Center ID',
    );
    const standardWeight = parseRequiredNumber(
      body.standardWeight,
      'Standard Weight',
    );
    const actualWeight = parseRequiredNumber(
      body.actualWeight,
      'Actual Weight',
    );
    const enteredBy = sessionEmployeeCode;
    const operationSignBy = emptyToNull(body.operationSignBy);
    const qualitySignBy = emptyToNull(body.qualitySignBy);
    const crBy = sessionEmployeeCode;

    if (!entryDate) {
      return NextResponse.json(
        { success: false, message: 'Entry Date is required.' },
        { status: 400 },
      );
    }

    const pool = await getConnection();
    const masterCheck = await pool
      .request()
      .input('ShiftID', sql.Int, shiftId)
      .input('WorkCenterID', sql.Int, workCenterId)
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
      return NextResponse.json(
        { success: false, message: 'Please select a valid active shift.' },
        { status: 400 },
      );
    }

    if (recordsets[1].length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: 'Please select a valid active work center.',
        },
        { status: 400 },
      );
    }

    const employeeCheck = await pool
      .request()
      .input('EnteredBy', sql.VarChar(20), enteredBy)
      .input('OperationSignBy', sql.VarChar(20), operationSignBy)
      .input('QualitySignBy', sql.VarChar(20), qualitySignBy)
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

        SELECT Employee_Code
        FROM [Employee_DB].[dbo].[Employee_Master]
        WHERE CAST(Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT = @EnteredBy
          AND Status = 1
      `);
    const employeeRecordsets = employeeCheck.recordsets as [
      sql.IRecordSet<{
        FieldName: string;
        EmployeeID: string;
      }>,
      sql.IRecordSet<{ Employee_Code: string | number }>,
    ];
    const invalidEmployees = employeeRecordsets[0] as {
      FieldName: string;
      EmployeeID: string;
    }[];

    if (employeeRecordsets[1].length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: 'Logged-in employee is not active in Employee Master.',
        },
        { status: 400 },
      );
    }

    if (invalidEmployees.length > 0) {
      return NextResponse.json(
        {
          success: false,
          message: formatEmployeeValidationMessage(invalidEmployees),
        },
        { status: 400 },
      );
    }

    const result = await pool
      .request()
      .input('EntryDate', sql.Date, entryDate)
      .input('ShiftID', sql.Int, shiftId)
      .input('WorkCenterID', sql.Int, workCenterId)
      .input('StandardWeight', sql.Decimal(10, 2), standardWeight)
      .input('ActualWeight', sql.Decimal(10, 2), actualWeight)
      .input('EnteredBy', sql.VarChar(20), enteredBy)
      .input('OperationSignBy', sql.VarChar(20), operationSignBy)
      .input('QualitySignBy', sql.VarChar(20), qualitySignBy)
      .input('Remark', sql.VarChar(255), emptyToNull(body.remark))
      .input('CrBy', sql.VarChar(20), crBy)
      .query(`
        INSERT INTO dbo.WeightEntries (
          EntryDate,
          ShiftID,
          WorkCenterID,
          StandardWeight,
          ActualWeight,
          EnteredBy,
          OperationSignBy,
          QualitySignBy,
          Remark,
          CrBy,
          CrDt,
          IsActive
        )
        OUTPUT INSERTED.EntryID
        VALUES (
          @EntryDate,
          @ShiftID,
          @WorkCenterID,
          @StandardWeight,
          @ActualWeight,
          @EnteredBy,
          @OperationSignBy,
          @QualitySignBy,
          @Remark,
          @CrBy,
          GETDATE(),
          1
        )
      `);

    return NextResponse.json({
      success: true,
      message: 'Weight entry saved successfully.',
      entryId: result.recordset[0]?.EntryID,
    });
  } catch (error) {
    console.error('Weight Entry API Error:', error);

    if (error instanceof Error && error.message.endsWith('is required.')) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { success: false, message: 'Internal server error.' },
      { status: 500 },
    );
  }
}
