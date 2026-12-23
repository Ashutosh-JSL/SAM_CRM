import type { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import * as sql from 'mssql';
import { comparePassword } from '@/lib/aesEncryption';
import { getAuthConfig } from '@/lib/config';
import { getConnection } from '@/lib/dbConnect';
import { getDarwinFullNameExpression } from '@/lib/server/sqlFragments';

type LoginRow = {
  Employee_Code: string | number;
  Employee_Name: string | null;
  Emp_Pwd: string | null;
  E_MAIL: string | null;
  Role_ID: number | null;
  Role_Desc: string | null;
  Department_Name: string | null;
  Reporting_Employee_Code: string | null;
  Reporting_Name: string | null;
};

type AuthUser = {
  id: string;
  employeeCode: string;
  name: string;
  username: string;
  email: string;
  department: string;
  reportingEmployeeCode: string;
  reportingName: string;
  isReportingOfficer: boolean;
  isInReportingTeam: boolean;
  role: string;
  roles: string[];
  roleIds: number[];
};

type DarwainProfile = {
  Department_Name: string | null;
  Email: string | null;
  Reporting_Employee_Code: string | null;
  Reporting_Name: string | null;
  Is_Reporting_Officer: number | boolean | null;
  Is_In_Reporting_Team: number | boolean | null;
};

function normalizeText(value: string | null | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

async function getDarwainProfile(employeeCode: string) {
  const pool = await getConnection();
  const result = await pool
    .request()
    .input('EmployeeCode', sql.NVarChar(20), employeeCode)
    .query(`
      SELECT TOP (1)
        d.Department_Name,
        COALESCE(
          NULLIF(LTRIM(RTRIM(e.E_MAIL)), N''),
          NULLIF(LTRIM(RTRIM(d.[Company_Email_Id])), N'')
        ) AS Email,
        ReportingTeam.ReportingOfficer AS Reporting_Employee_Code,
        ${getDarwinFullNameExpression('ReportingDarwin')} AS Reporting_Name,
        CASE
          WHEN EXISTS (
            SELECT 1
            FROM dbo.Reporting_Team_Master AS TeamMember
            WHERE TeamMember.ReportingOfficer COLLATE DATABASE_DEFAULT =
              @EmployeeCode COLLATE DATABASE_DEFAULT
              AND ISNULL(TeamMember.IsActive, 1) = 1
          ) THEN 1
          ELSE 0
        END AS Is_Reporting_Officer,
        CASE
          WHEN EXISTS (
            SELECT 1
            FROM dbo.Reporting_Team_Master AS AssignedMember
            WHERE AssignedMember.EmployeeCode COLLATE DATABASE_DEFAULT =
              @EmployeeCode COLLATE DATABASE_DEFAULT
              AND ISNULL(AssignedMember.IsActive, 1) = 1
              AND NULLIF(LTRIM(RTRIM(AssignedMember.ReportingOfficer)), '') IS NOT NULL
          ) THEN 1
          ELSE 0
        END AS Is_In_Reporting_Team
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
        AND NULLIF(LTRIM(RTRIM(ReportingTeam.ReportingOfficer)), '') IS NOT NULL
      LEFT JOIN [Employee_DB].[dbo].[Darwain_Employee_Master] AS ReportingDarwin
        ON ReportingDarwin.Employee_Id COLLATE DATABASE_DEFAULT =
          ReportingTeam.ReportingOfficer COLLATE DATABASE_DEFAULT
    `);

  return result.recordset[0] as DarwainProfile | undefined;
}

async function getUserRoleAccess(employeeCode: string) {
  const pool = await getConnection();
  const result = await pool
    .request()
    .input('EmployeeCode', sql.NVarChar(20), employeeCode)
    .query(`
      SELECT
        r.Role_ID,
        r.Role_Desc
      FROM dbo.Role_Auth er
      INNER JOIN dbo.Role_Master r
        ON r.Role_ID = er.Role_ID
        AND ISNULL(r.IsActive, 1) = 1
      WHERE er.UserID COLLATE DATABASE_DEFAULT = @EmployeeCode COLLATE DATABASE_DEFAULT
        AND ISNULL(er.IsActive, 1) = 1
    `);

  const rows = result.recordset as Array<{
    Role_ID: number | null;
    Role_Desc: string | null;
  }>;

  return {
    roles: Array.from(
      new Set(
        rows
          .map((row) => normalizeText(row.Role_Desc))
          .filter((role): role is string => Boolean(role)),
      ),
    ),
    roleIds: Array.from(
      new Set(
        rows
          .map((row) => row.Role_ID)
          .filter((roleId): roleId is number => Number.isInteger(roleId)),
      ),
    ),
  };
}

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        username: { label: 'Username', type: 'text' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.username || !credentials?.password) {
          throw new Error('Missing username or password');
        }

        try {
          const login = credentials.username.trim();
          const pool = await getConnection();
          const result = await pool
            .request()
            .input('login', sql.NVarChar(100), login)
            .query(`
              SELECT
                e.Employee_Code,
                e.Employee_Name,
                e.Emp_Pwd,
                COALESCE(
                  NULLIF(LTRIM(RTRIM(e.E_MAIL)), N''),
                  NULLIF(LTRIM(RTRIM(d.[Company_Email_Id])), N'')
                ) AS E_MAIL,
                r.Role_ID,
                r.Role_Desc,
                d.Department_Name,
                ReportingTeam.ReportingOfficer AS Reporting_Employee_Code,
                ${getDarwinFullNameExpression('ReportingDarwin')} AS Reporting_Name
              FROM [Employee_DB].[dbo].[Employee_Master] e
              LEFT JOIN [Employee_DB].[dbo].[Darwain_Employee_Master] d
                ON d.Employee_Id COLLATE DATABASE_DEFAULT = CAST(e.Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT
              LEFT JOIN dbo.Reporting_Team_Master AS ReportingTeam
                ON ReportingTeam.EmployeeCode COLLATE DATABASE_DEFAULT =
                  CAST(e.Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT
                AND ISNULL(ReportingTeam.IsActive, 1) = 1
              LEFT JOIN [Employee_DB].[dbo].[Darwain_Employee_Master] AS ReportingDarwin
                ON ReportingDarwin.Employee_Id COLLATE DATABASE_DEFAULT =
                  ReportingTeam.ReportingOfficer COLLATE DATABASE_DEFAULT
              LEFT JOIN dbo.Role_Auth er
                ON er.UserID = CAST(e.Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT
                AND ISNULL(er.IsActive, 1) = 1
              LEFT JOIN dbo.Role_Master r
                ON r.Role_ID = er.Role_ID
                AND ISNULL(r.IsActive, 1) = 1
              WHERE (
                CAST(e.Employee_Code AS nvarchar(20)) COLLATE DATABASE_DEFAULT = @login
                OR e.E_MAIL COLLATE DATABASE_DEFAULT = @login
              )
              AND e.Status = 1
            `);
          const rows = result.recordset as LoginRow[];

          if (rows.length === 0) {
            throw new Error('User does not exist');
          }

          const user = rows[0];
          const employeeCode = normalizeText(String(user.Employee_Code));

          if (!employeeCode) {
            throw new Error('Invalid user session');
          }

          if (!user.Emp_Pwd || !comparePassword(credentials.password, user.Emp_Pwd)) {
            throw new Error('Invalid credentials');
          }

          const roles = Array.from(
            new Set(
              rows
                .map((row) => normalizeText(row.Role_Desc))
                .filter((role): role is string => Boolean(role)),
            ),
          );
          const roleIds = Array.from(
            new Set(
              rows
                .map((row) => row.Role_ID)
                .filter((roleId): roleId is number => Number.isInteger(roleId)),
            ),
          );

          if (roles.length === 0) {
            throw new Error('No role assigned to this user');
          }

          const defaultRole = roles.includes('Admin')
            ? 'Admin'
            : roles.includes('Incharge')
              ? 'Incharge'
              : roles[0];

          const reportingProfile = await getDarwainProfile(employeeCode);
          const authUser: AuthUser = {
            id: employeeCode,
            employeeCode,
            name: normalizeText(user.Employee_Name) ?? employeeCode,
            username: normalizeText(user.Employee_Name) ?? employeeCode,
            email: normalizeText(user.E_MAIL) ?? '',
            department: normalizeText(user.Department_Name) ?? '',
            reportingEmployeeCode:
              normalizeText(user.Reporting_Employee_Code) ?? '',
            reportingName: normalizeText(user.Reporting_Name) ?? '',
            isReportingOfficer: Boolean(reportingProfile?.Is_Reporting_Officer),
            isInReportingTeam: Boolean(reportingProfile?.Is_In_Reporting_Team),
            role: defaultRole,
            roles,
            roleIds,
          };

          return authUser;
        } catch (error: unknown) {
          console.error('Auth Error:', error);
          const message =
            error instanceof Error ? error.message : 'Authentication failed';
          throw new Error(message);
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.role = user.role;
        token.roles = user.roles;
        token.roleIds = user.roleIds;
        token.name = user.name;
        token.username = user.username;
        token.email = user.email;
        token.employeeCode = user.employeeCode;
        token.department = user.department;
        token.reportingEmployeeCode = user.reportingEmployeeCode;
        token.reportingName = user.reportingName;
        token.isReportingOfficer = Boolean(user.isReportingOfficer);
        token.isInReportingTeam = Boolean(user.isInReportingTeam);
      }

      if (trigger === 'update' && session?.role) {
        if (token.roles?.includes(session.role)) {
          token.role = session.role;
        } else {
          console.error(
            'JWT Callback: Role update failed - role not allowed or roles missing',
            { tokenRoles: token.roles, requested: session.role },
          );
        }
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        const employeeCode = String(token.employeeCode ?? token.sub ?? '');

        if (employeeCode) {
          const [profile, roleAccess] = await Promise.all([
            getDarwainProfile(employeeCode),
            getUserRoleAccess(employeeCode),
          ]);
          const department = normalizeText(String(token.department ?? ''));

          token.department =
            department ?? normalizeText(profile?.Department_Name) ?? '';
          token.email =
            normalizeText(typeof token.email === 'string' ? token.email : '') ??
            normalizeText(profile?.Email) ??
            '';
          token.reportingEmployeeCode =
            normalizeText(profile?.Reporting_Employee_Code) ?? '';
          token.reportingName =
            normalizeText(profile?.Reporting_Name) ?? '';
          token.isReportingOfficer = Boolean(profile?.Is_Reporting_Officer);
          token.isInReportingTeam = Boolean(profile?.Is_In_Reporting_Team);
          if (roleAccess.roles.length > 0) {
            token.roles = roleAccess.roles;
          }
          token.roleIds = roleAccess.roleIds;
        }

        session.user.id =
          typeof token.sub === 'string'
            ? token.sub
            : String(token.employeeCode ?? '');
        session.user.role = String(token.role ?? '');
        session.user.roles = Array.isArray(token.roles) ? token.roles : [];
        session.user.roleIds = Array.isArray(token.roleIds)
          ? token.roleIds
          : [];
        session.user.name = String(token.name ?? token.username ?? '');
        session.user.username = String(token.username ?? '');
        session.user.email = String(token.email ?? '');
        session.user.employeeCode = String(token.employeeCode ?? '');
        session.user.department = String(token.department ?? '');
        session.user.reportingEmployeeCode = String(
          token.reportingEmployeeCode ?? '',
        );
        session.user.reportingName = String(token.reportingName ?? '');
        session.user.isReportingOfficer = Boolean(token.isReportingOfficer);
        session.user.isInReportingTeam = Boolean(token.isInReportingTeam);
      }

      return session;
    },
  },
  pages: {
    signIn: '/login',
  },
  session: {
    strategy: 'jwt',
    maxAge: 8 * 60 * 60,
    updateAge: 60 * 60,
  },
  secret: getAuthConfig().secret,
};
