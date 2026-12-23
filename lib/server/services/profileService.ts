import * as sql from 'mssql';
import { getConnection } from '@/lib/dbConnect';
import { getDarwinFullNameExpression } from '@/lib/server/sqlFragments';

export type ReportingTeamMember = {
  employeeCode: string;
  employeeName: string;
};

export type UserProfileDetails = {
  employeeCode: string;
  email: string;
  department: string;
  reportingEmployeeCode: string;
  reportingName: string;
  roles: string[];
  reportingTeamMembers: ReportingTeamMember[];
};

function normalizeText(value: string | null | undefined): string {
  return value?.trim() ?? '';
}

export async function getUserProfileDetails(
  employeeCode: string,
): Promise<UserProfileDetails> {
  const normalizedCode = employeeCode.trim();
  const pool = await getConnection();

  const result = await pool
    .request()
    .input('EmployeeCode', sql.NVarChar(20), normalizedCode)
    .query(`
      SELECT TOP (1)
        COALESCE(
          NULLIF(LTRIM(RTRIM(e.E_MAIL)), N''),
          NULLIF(LTRIM(RTRIM(d.[Company_Email_Id])), N'')
        ) AS Email,
        NULLIF(LTRIM(RTRIM(d.Department_Name)), N'') AS Department,
        NULLIF(LTRIM(RTRIM(ReportingTeam.ReportingOfficer)), N'') AS ReportingEmployeeCode,
        ${getDarwinFullNameExpression('ReportingDarwin')} AS ReportingName
      FROM (SELECT @EmployeeCode AS EmployeeCode) AS Target
      LEFT JOIN [Employee_DB].[dbo].[Employee_Master] AS e
        ON CAST(e.Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT =
          Target.EmployeeCode COLLATE DATABASE_DEFAULT
      LEFT JOIN [Employee_DB].[dbo].[Darwain_Employee_Master] AS d
        ON d.Employee_Id COLLATE DATABASE_DEFAULT =
          Target.EmployeeCode COLLATE DATABASE_DEFAULT
      LEFT JOIN dbo.Reporting_Team_Master AS ReportingTeam
        ON ReportingTeam.EmployeeCode COLLATE DATABASE_DEFAULT =
          Target.EmployeeCode COLLATE DATABASE_DEFAULT
        AND ISNULL(ReportingTeam.IsActive, 1) = 1
        AND NULLIF(LTRIM(RTRIM(ReportingTeam.ReportingOfficer)), N'') IS NOT NULL
      LEFT JOIN [Employee_DB].[dbo].[Darwain_Employee_Master] AS ReportingDarwin
        ON ReportingDarwin.Employee_Id COLLATE DATABASE_DEFAULT =
          ReportingTeam.ReportingOfficer COLLATE DATABASE_DEFAULT

      SELECT DISTINCT r.Role_Desc
      FROM dbo.Role_Auth AS er
      INNER JOIN dbo.Role_Master AS r
        ON r.Role_ID = er.Role_ID
        AND ISNULL(r.IsActive, 1) = 1
      WHERE er.UserID COLLATE DATABASE_DEFAULT = @EmployeeCode COLLATE DATABASE_DEFAULT
        AND ISNULL(er.IsActive, 1) = 1
      ORDER BY r.Role_Desc

      SELECT DISTINCT
        LTRIM(RTRIM(CAST(TeamMember.EmployeeCode AS nvarchar(20)))) AS EmployeeCode,
        COALESCE(
          ${getDarwinFullNameExpression('Darwin')},
          NULLIF(LTRIM(RTRIM(CAST(EmployeeMaster.Employee_Name AS nvarchar(100)) COLLATE DATABASE_DEFAULT)), N''),
          LTRIM(RTRIM(CAST(TeamMember.EmployeeCode AS nvarchar(100))))
        ) AS EmployeeName
      FROM dbo.Reporting_Team_Master AS TeamMember
      LEFT JOIN [Employee_DB].[dbo].[Darwain_Employee_Master] AS Darwin
        ON Darwin.Employee_Id COLLATE DATABASE_DEFAULT =
          TeamMember.EmployeeCode COLLATE DATABASE_DEFAULT
      LEFT JOIN [Employee_DB].[dbo].[Employee_Master] AS EmployeeMaster
        ON CAST(EmployeeMaster.Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT =
          TeamMember.EmployeeCode COLLATE DATABASE_DEFAULT
        AND ISNULL(EmployeeMaster.Status, 1) = 1
      WHERE LTRIM(RTRIM(TeamMember.ReportingOfficer)) COLLATE DATABASE_DEFAULT =
        @EmployeeCode COLLATE DATABASE_DEFAULT
        AND ISNULL(TeamMember.IsActive, 1) = 1
        AND NULLIF(LTRIM(RTRIM(TeamMember.EmployeeCode)), N'') IS NOT NULL
      ORDER BY EmployeeName, EmployeeCode
    `);

  const recordsets = result.recordsets as [
    sql.IRecordSet<{
      Email: string | null;
      Department: string | null;
      ReportingEmployeeCode: string | null;
      ReportingName: string | null;
    }>,
    sql.IRecordSet<{ Role_Desc: string | null }>,
    sql.IRecordSet<{ EmployeeCode: string | null; EmployeeName: string | null }>,
  ];

  const profileRow = recordsets[0]?.[0];
  const roleRows = recordsets[1] ?? [];
  const teamRows = recordsets[2] ?? [];

  const roles = Array.from(
    new Set(
      roleRows
        .map((row) => normalizeText(row.Role_Desc))
        .filter(Boolean),
    ),
  );

  const reportingTeamMembers: ReportingTeamMember[] = teamRows
    .map((row) => {
      const code = normalizeText(row.EmployeeCode);
      const name = normalizeText(row.EmployeeName) || code;
      return { employeeCode: code, employeeName: name };
    })
    .filter((member) => Boolean(member.employeeCode));

  return {
    employeeCode: normalizedCode,
    email: normalizeText(profileRow?.Email),
    department: normalizeText(profileRow?.Department),
    reportingEmployeeCode: normalizeText(profileRow?.ReportingEmployeeCode),
    reportingName: normalizeText(profileRow?.ReportingName),
    roles,
    reportingTeamMembers,
  };
}
