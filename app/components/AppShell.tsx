'use client';

import Link from 'next/link';
import { signOut, useSession } from 'next-auth/react';
import { usePathname, useRouter } from 'next/navigation';
import { ReactNode, useEffect } from 'react';
import { hasRole } from '@/lib/roles';

export type UserSession = {
  userId?: string;
  employeeCode?: string;
  name?: string | null;
  username?: string | null;
  email?: string | null;
  designation?: string | null;
  department?: string | null;
  reportingEmployeeCode?: string | null;
  reportingName?: string | null;
  section?: string | null;
  role?: string | null;
  roles?: string[];
};

type AppShellProps = {
  pageTitle: string;
  children: (user: UserSession) => ReactNode;
};

export default function AppShell({ pageTitle, children }: AppShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const sessionUser = session?.user;
  const user: UserSession | null = sessionUser
    ? {
        userId: sessionUser.employeeCode || sessionUser.id,
        employeeCode: sessionUser.employeeCode,
        name: sessionUser.name,
        username: sessionUser.username,
        email: sessionUser.email,
        department: sessionUser.department,
        reportingEmployeeCode: sessionUser.reportingEmployeeCode,
        reportingName: sessionUser.reportingName,
        role: sessionUser.role,
        roles: sessionUser.roles,
      }
    : null;

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.replace('/login');
    }
  }, [router, status]);

  const handleLogout = async () => {
    await signOut({ callbackUrl: '/login' });
  };

  if (status === 'loading' || !user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f6f8f7] text-slate-700">
        <p className="text-sm font-medium">Opening SAM workspace...</p>
      </main>
    );
  }

  const displayName = user.name || user.username || user.userId;
  const isAdmin = hasRole(user.roles, 'Admin');
  const navItems = [
    { href: '/', label: 'Weight Entries' },
    ...(isAdmin
      ? [
          { href: '/admin-portal', label: 'Admin Portal' },
          { href: '/role-master', label: 'Role Master' },
        ]
      : []),
    { href: '/master-data', label: 'Master Data' },
  ];

  return (
    <main className="min-h-screen bg-[#f6f8f7] text-slate-950">
      <nav className="border-b border-slate-200 bg-white ">
        <div className="mx-auto flex max-w-full flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-full items-center justify-center rounded-md bg-[#123c35] text-base font-black text-[#f4b942]">
              SAM
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#1b8484]">
                Shift Accountability Management
              </p>
              <h1 className="text-lg font-semibold text-slate-950">
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex rounded-md border border-slate-200 bg-slate-50 p-1">
              {navItems.map((item) => {
                const isActive = pathname === item.href;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`rounded px-3 py-2 text-sm font-semibold transition ${
                      isActive
                        ? 'bg-white text-[#123c35] shadow-sm'
                        : 'text-slate-600 hover:text-[#123c35]'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-slate-900">
                {displayName}
              </p>
              <p className="text-xs text-slate-500">
                {[user.employeeCode, user.role].filter(Boolean).join(' / ')}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="h-10 rounded-md border border-slate-300 px-4 text-sm font-semibold text-slate-700 transition hover:border-[#123c35] hover:text-[#123c35]"
            >
              Logout
            </button>
          </div>
        </div>
      </nav>

      {children(user)}
    </main>
  );
}
