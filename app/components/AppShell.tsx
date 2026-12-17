'use client';

import Image from 'next/image';
import Link from 'next/link';
import { signOut, useSession } from 'next-auth/react';
import { usePathname, useRouter } from 'next/navigation';
import { ReactNode, useEffect, useState } from 'react';
import jsLogo from '@/public/Jslogo.png';
import { hasInstrumentationRole, hasQualityRole, hasRole } from '@/lib/roles';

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
  isReportingOfficer?: boolean;
  section?: string | null;
  role?: string | null;
  roles?: string[];
  roleIds?: number[];
};

type AppShellProps = {
  pageTitle: string;
  children: (user: UserSession) => ReactNode;
};

export default function AppShell({ pageTitle, children }: AppShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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
        isReportingOfficer: sessionUser.isReportingOfficer,
        role: sessionUser.role,
        roles: sessionUser.roles,
        roleIds: sessionUser.roleIds,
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

  if (!user) {
    return null;
  }

  const displayName = user.name || user.username || user.userId;
  const userInitials =
    displayName
      ?.trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'U';
  const isAdmin = hasRole(user.roles, 'Admin');
  const isReportingApprover =
    Boolean(user.isReportingOfficer) || hasRole(user.roles, 'Approval');
  const isQuality = hasQualityRole(user.roles, user.roleIds);
  const isInstrumentation = hasInstrumentationRole(user.roles, user.roleIds);
  const navItems = [
    { href: '/weight-entries', label: 'Weight Entries' },
    ...(isReportingApprover
      ? [{ href: '/reporting-approval', label: 'Reporting Approval' }]
      : []),
    ...(isQuality ? [{ href: '/quality', label: 'Quality Approval' }] : []),
    ...(isInstrumentation
      ? [{ href: '/instrumentation', label: 'Instrumentation' }]
      : []),
    ...(isAdmin
      ? [
          { href: '/admin-portal', label: 'Admin Portal' },
          { href: '/role-master', label: 'Role Master' },
        ]
      : []),
    { href: '/master-data', label: 'Master Data' },
  ];

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#f6f7f6] text-slate-900">
      <header className="sticky top-0 z-40 w-full border-b border-slate-200/90 bg-white/95 shadow-xs backdrop-blur-md">
        <nav
          aria-label="Primary navigation"
          className="flex w-full items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8"
        >
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/weight-entries"
              aria-label="Go to Weight Entries home"
              className="shrink-0 rounded-md py-1 transition-opacity duration-150 hover:opacity-85"
            >
              <Image
                src={jsLogo}
                alt="Jindal Stainless Limited Logo"
                loading="eager"
                unoptimized
                className="h-6 w-auto object-contain sm:h-7"
              />
            </Link>
            <span
              className="hidden h-7 w-px shrink-0 bg-slate-200 sm:block"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="hidden text-[11px] font-medium uppercase tracking-[0.14em] text-[#113831]/75 sm:block">
                Shift Accountability
              </p>
              <h1 className="truncate text-sm font-semibold tracking-tight text-slate-900 sm:text-base">
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className="hidden items-center gap-2.5 md:flex">
            <div className="flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50/90 p-1">
              {navItems.map((item) => {
                const isActive = pathname === item.href;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? 'page' : undefined}
                    className={`cursor-pointer whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
                      isActive
                        ? 'bg-white text-[#113831] shadow-xs ring-1 ring-slate-200/80'
                        : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>

            <div className="hidden items-center gap-2.5 border-l border-slate-200 pl-3 lg:flex">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#113831] text-[11px] font-semibold text-white">
                {userInitials}
              </div>
              <div className="max-w-[160px] text-left">
                <p className="truncate text-xs font-medium leading-tight text-slate-900">
                  {displayName}
                </p>
                <p className="truncate font-mono text-[11px] leading-tight text-slate-600">
                  {[user.employeeCode, user.role].filter(Boolean).join(' · ')}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="h-9 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors duration-150 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
            >
              Logout
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((open) => !open)}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-panel"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 md:hidden"
          >
            {mobileMenuOpen ? (
              <svg
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            ) : (
              <svg
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 6h16M4 12h16M4 18h16"
                />
              </svg>
            )}
          </button>
        </nav>

        {mobileMenuOpen ? (
          <div
            id="mobile-nav-panel"
            className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-slate-200 bg-white px-4 py-3 md:hidden"
          >
            <div className="mb-3 flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#113831] text-xs font-semibold text-white">
                {userInitials}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-900">
                  {displayName}
                </p>
                <p className="truncate font-mono text-xs text-slate-600">
                  {[user.employeeCode, user.role].filter(Boolean).join(' · ')}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              {navItems.map((item) => {
                const isActive = pathname === item.href;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[#113831] text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="mt-3 flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              Logout
            </button>
          </div>
        ) : null}
      </header>

      <main className="w-full">{children(user)}</main>
    </div>
  );
}
