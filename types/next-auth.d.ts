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
      role: string;
      roles: string[];
    } & DefaultSession['user'];
  }

  interface User {
    employeeCode: string;
    username: string;
    department: string;
    reportingEmployeeCode: string;
    reportingName: string;
    role: string;
    roles: string[];
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    employeeCode?: string;
    username?: string;
    department?: string;
    reportingEmployeeCode?: string;
    reportingName?: string;
    role?: string;
    roles?: string[];
  }
}
