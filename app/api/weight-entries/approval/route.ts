import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import * as sql from 'mssql';
import { authOptions } from '@/app/api/auth/[...nextauth]/options';
import { getConnection } from '@/lib/dbConnect';

type ApprovalStatus = 'Pending' | 'Approved' | 'Rejected';

type ApprovalRequest = {
  entryIds?: unknown;
  approvalFor?: unknown;
  sendToRole?: unknown;
  reportingEmployeeCodes?: unknown;
  reportingEmployeeName?: unknown;
  approvalStatus?: unknown;
};

function isEntryIdList(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      (entryId) => Number.isInteger(entryId) && Number(entryId) > 0,
    )
  );
}

function isEmployeeCodeList(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      (employeeCode) =>
        typeof employeeCode === 'string' && Boolean(employeeCode.trim()),
    )
  );
}

function isReportingApprovalStatus(value: string): value is ApprovalStatus {
  return ['Pending', 'Approved', 'Rejected'].includes(value);
}

export async function POST(request: Request) {
  let body: ApprovalRequest;

  try {
    body = (await request.json()) as ApprovalRequest;
  } catch {
    return NextResponse.json(
      {
        success: false,
        message: 'Invalid approval request.',
      },
      { status: 400 },
    );
  }

  const session = await getServerSession(authOptions);
  const sessionEmployeeCode = session?.user.employeeCode || session?.user.id;

  if (!sessionEmployeeCode) {
    return NextResponse.json(
      { success: false, message: 'Please sign in again.' },
      { status: 401 },
    );
  }

  if (!isEntryIdList(body.entryIds)) {
    return NextResponse.json(
      {
        success: false,
        message: 'Select at least one valid entry for approval.',
      },
      { status: 400 },
    );
  }

  const approvalFor =
    typeof body.approvalFor === 'string' && body.approvalFor.trim()
      ? body.approvalFor.trim()
      : 'reporting';
  const sendToRole =
    typeof body.sendToRole === 'string' && body.sendToRole.trim()
      ? body.sendToRole.trim()
      : 'Reporting';
  const reportingEmployeeCodes = isEmployeeCodeList(body.reportingEmployeeCodes)
    ? Array.from(
        new Set(
          body.reportingEmployeeCodes.map((employeeCode) =>
            employeeCode.trim(),
          ),
        ),
      )
    : [];
  const reportingEmployeeName =
    typeof body.reportingEmployeeName === 'string' &&
    body.reportingEmployeeName.trim()
      ? body.reportingEmployeeName.trim()
      : '';
  const requestedApprovalStatus =
    typeof body.approvalStatus === 'string' && body.approvalStatus.trim()
      ? body.approvalStatus.trim()
      : 'Pending';
  const approvalStatus = isReportingApprovalStatus(requestedApprovalStatus)
    ? requestedApprovalStatus
    : null;

  if (!approvalStatus) {
    return NextResponse.json(
      {
        success: false,
        message: 'Approval status must be Pending, Approved, or Rejected.',
      },
      { status: 400 },
    );
  }

  if (approvalFor.toLowerCase() === 'reporting' && reportingEmployeeCodes.length === 0) {
    return NextResponse.json(
      {
        success: false,
        message: 'Reporting employee code is required for reporting approval.',
      },
      { status: 400 },
    );
  }

  const reportingTarget =
    reportingEmployeeCodes.length === 1
      ? [reportingEmployeeName, reportingEmployeeCodes[0]]
          .filter(Boolean)
          .join(' - ')
      : `${reportingEmployeeCodes.length} reporting officers`;

  try {
    const pool = await getConnection();
    const entryIdList = body.entryIds.join(',');

    if (approvalStatus === 'Pending') {
      const submittedEntries = await pool.request().query(`
        SELECT EntryID, ReportingApprovalStatus
        FROM dbo.WeightEntries
        WHERE EntryID IN (${entryIdList})
          AND ISNULL(IsActive, 1) = 1
          AND ReportingApprovalStatus IN ('Pending', 'Approved', 'Rejected')
      `);

      if (submittedEntries.recordset.length > 0) {
        return NextResponse.json(
          {
            success: false,
            message:
              'Rows already pending, approved, or rejected cannot be sent for approval again.',
          },
          { status: 409 },
        );
      }
    }

    const result = await pool
      .request()
      .input('ReportingApprovalStatus', sql.VarChar(20), approvalStatus)
      .input('UpBy', sql.VarChar(20), sessionEmployeeCode)
      .query(`
        UPDATE dbo.WeightEntries
        SET
          ReportingApprovalStatus = @ReportingApprovalStatus,
          ReportingApprovalBy = @UpBy,
          ReportingApprovalDt = GETDATE(),
          UpBy = @UpBy,
          UpDt = GETDATE()
        WHERE EntryID IN (${entryIdList})
          AND ISNULL(IsActive, 1) = 1
      `);

    if (result.rowsAffected[0] === 0) {
      return NextResponse.json(
        {
          success: false,
          message: 'No active weight entries were updated.',
        },
        { status: 404 },
      );
    }
  } catch (error) {
    console.error('Weight Entry Approval Error:', error);

    return NextResponse.json(
      {
        success: false,
        message:
          'Unable to save approval status. Please confirm the approval columns exist on WeightEntries.',
      },
      { status: 500 },
    );
  }

  return NextResponse.json({
    success: true,
    message:
      body.entryIds.length === 1
        ? `Entry ${body.entryIds[0]} ${approvalStatus.toLowerCase()} for ${approvalFor} approval to ${reportingTarget}.`
        : `${body.entryIds.length} entries sent to ${reportingTarget || sendToRole} for ${approvalFor} approval.`,
    entryIds: body.entryIds,
    approvalFor,
    sendToRole,
    reportingEmployeeCodes,
    reportingEmployeeName,
    approvalStatus,
  });
}
