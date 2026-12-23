import type { DefaultSession } from 'next-auth';

declare module 'next-auth' {
  interface Session {
    role?: string;
    user: {
      id: string;
      employeeCode: string;
      username: string;
      department: string;
      reportingEmployeeCode: string;
      reportingName: string;
      isReportingOfficer?: boolean;
      isInReportingTeam?: boolean;
      role: string;
      roles: string[];
      roleIds: number[];
    } & DefaultSession['user'];
  }

  interface User {
    employeeCode: string;
    username: string;
    department: string;
    reportingEmployeeCode: string;
    reportingName: string;
    isReportingOfficer?: boolean;
    isInReportingTeam?: boolean;
    role: string;
    roles: string[];
    roleIds: number[];
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    employeeCode?: string;
    username?: string;
    department?: string;
    reportingEmployeeCode?: string;
    reportingName?: string;
    isReportingOfficer?: boolean;
    isInReportingTeam?: boolean;
    role?: string;
    roles?: string[];
    roleIds?: number[];
  }
}
