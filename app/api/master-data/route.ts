import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import * as sql from 'mssql';
import { authOptions } from '@/app/api/auth/[...nextauth]/options';
import { getConnection } from '@/lib/dbConnect';

type MasterDataRequest = {
  type?: string;
  name?: string;
  employeeId?: string;
  role?: string;
};

type ShiftRecord = {
  ShiftID: number;
  ShiftName: string | null;
};

type WorkCenterRecord = {
  WorkCenterID: number;
  WorkCenterName: string | null;
};

type EmployeeRecord = {
  EmployeeID: string;
  EmployeeName: string | null;
  Role: string | null;
};

function normalizeName(value: string | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}
export async function GET() {
  try {
    const pool = await getConnection();
    const result = await pool.request().query(`
      SELECT ShiftID, ShiftName
      FROM dbo.Shifts
      WHERE ISNULL(IsActive, 1) = 1
      ORDER BY ShiftName

      SELECT WorkCenterID, WorkCenterName
      FROM dbo.WorkCenters
      WHERE ISNULL(IsActive, 1) = 1
      ORDER BY WorkCenterName

      SELECT EmployeeID, EmployeeName, Role
      FROM dbo.Employees
      WHERE ISNULL(IsActive, 1) = 1
      ORDER BY EmployeeName, EmployeeID
    `);
    const recordsets = result.recordsets as [
      sql.IRecordSet<ShiftRecord>,
      sql.IRecordSet<WorkCenterRecord>,
      sql.IRecordSet<EmployeeRecord>,
    ];

    return NextResponse.json({
      success: true,
      shifts: recordsets[0],
      workCenters: recordsets[1],
      employees: recordsets[2],
    });
  } catch (error) {
    console.error('Master Data GET Error:', error);

    return NextResponse.json(
      { success: false, message: 'Unable to load master data.' },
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
    const body = (await req.json()) as MasterDataRequest;
    const type = body.type?.trim().toLowerCase();
    const name = normalizeName(body.name);
    const employeeId = normalizeName(body.employeeId);
    const role = normalizeName(body.role);
    const crBy = sessionEmployeeCode;

    if (type !== 'employee' && !name) {
      return NextResponse.json(
        { success: false, message: 'Name is required.' },
        { status: 400 },
      );
    }
    const pool = await getConnection();

    if (type === 'shift') {
      const existing = await pool
        .request()
        .input('ShiftName', sql.VarChar(10), name)
        .query(`
          SELECT ShiftID
          FROM dbo.Shifts
          WHERE ShiftName = @ShiftName AND ISNULL(IsActive, 1) = 1
        `);

      if (existing.recordset.length > 0) {
        return NextResponse.json(
          { success: false, message: 'This shift already exists.' },
          { status: 409 },
        );
      }
      const result = await pool
        .request()
        .input('ShiftName', sql.VarChar(10), name)
        .input('CrBy', sql.VarChar(20), crBy)
        .query(`
          INSERT INTO dbo.Shifts (ShiftName, CrBy, CrDt, IsActive)
          OUTPUT INSERTED.ShiftID, INSERTED.ShiftName
          VALUES (@ShiftName, @CrBy, GETDATE(), 1)
        `);
      return NextResponse.json({
        success: true,
        message: 'Shift saved successfully.',
        item: result.recordset[0],
      });
    }

    if (type === 'employee') {
      if (!employeeId) {
        return NextResponse.json(
          { success: false, message: 'Employee ID is required.' },
          { status: 400 },
        );
      }

      if (!name) {
        return NextResponse.json(
          { success: false, message: 'Employee name is required.' },
          { status: 400 },
        );
      }

      const existing = await pool
        .request()
        .input('EmployeeID', sql.VarChar(20), employeeId)
        .query(`
          SELECT EmployeeID
          FROM dbo.Employees
          WHERE EmployeeID = @EmployeeID AND ISNULL(IsActive, 1) = 1
        `);

      if (existing.recordset.length > 0) {
        return NextResponse.json(
          { success: false, message: 'This employee already exists.' },
          { status: 409 },
        );
      }
      const result = await pool
        .request()
        .input('EmployeeID', sql.VarChar(20), employeeId)
        .input('EmployeeName', sql.VarChar(100), name)
        .input('Role', sql.VarChar(50), role)
        .input('CrBy', sql.VarChar(20), crBy)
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

      return NextResponse.json({
        success: true,
        message: 'Employee saved successfully.',
        item: result.recordset[0],
      });
    }

    if (type === 'work-center') {
      const existing = await pool
        .request()
        .input('WorkCenterName', sql.VarChar(100), name)
        .query(`
          SELECT WorkCenterID
          FROM dbo.WorkCenters
          WHERE WorkCenterName = @WorkCenterName AND ISNULL(IsActive, 1) = 1
        `);

      if (existing.recordset.length > 0) {
        return NextResponse.json(
          { success: false, message: 'This work center already exists.' },
          { status: 409 },
        );
      }

      const result = await pool
        .request()
        .input('WorkCenterName', sql.VarChar(100), name)
        .input('CrBy', sql.VarChar(20), crBy)
        .query(`
          INSERT INTO dbo.WorkCenters (WorkCenterName, CrBy, CrDt, IsActive)
          OUTPUT INSERTED.WorkCenterID, INSERTED.WorkCenterName
          VALUES (@WorkCenterName, @CrBy, GETDATE(), 1)
        `);

      return NextResponse.json({
        success: true,
        message: 'Work center saved successfully.',
        item: result.recordset[0],
      });
    }

    return NextResponse.json(
      { success: false, message: 'Master data type is invalid.' },
      { status: 400 },
    );
  } catch (error) {
    console.error('Master Data POST Error:', error);

    return NextResponse.json(
      { success: false, message: 'Unable to save master data.' },
      { status: 500 },
    );
  }
}
