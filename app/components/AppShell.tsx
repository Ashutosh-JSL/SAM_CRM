'use client';

import Image from 'next/image';
import Link from 'next/link';
import { signOut, useSession } from 'next-auth/react';
import { usePathname, useRouter } from 'next/navigation';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { ChevronDown, Hash, Mail, ShieldCheck, UserCheck, Users, X } from 'lucide-react';
import jsLogo from '@/public/Jslogo.png';
import { hasInstrumentationRole, hasQualityRole, hasRole } from '@/lib/roles';

type ReportingTeamMember = {
  employeeCode: string;
  employeeName: string;
};

type UserProfileDetails = {
  employeeCode: string;
  email: string;
  department: string;
  reportingEmployeeCode: string;
  reportingName: string;
  roles: string[];
  reportingTeamMembers: ReportingTeamMember[];
};

function ReportingTeamList({
  members,
  hasLoaded,
  isLoading,
  errorMessage,
  compact = false,
}: {
  members: ReportingTeamMember[];
  hasLoaded: boolean;
  isLoading: boolean;
  errorMessage: string;
  compact?: boolean;
}) {
  if (isLoading && !hasLoaded) {
    return (
      <span className="text-slate-500">Loading reporting employees...</span>
    );
  }

  if (errorMessage && !hasLoaded) {
    return <span className="text-red-700">{errorMessage}</span>;
  }

  if (members.length === 0) {
    return (
      <span className="text-slate-500">No employees reporting to you</span>
    );
  }

  return (
    <ul
      className={
        compact
          ? 'max-h-32 space-y-1 overflow-y-auto pr-1'
          : 'max-h-40 space-y-1.5 overflow-y-auto pr-1'
      }
    >
      {members.map((member) => (
        <li
          key={member.employeeCode}
          className={`flex items-center justify-between gap-2 border border-slate-200/80 ${
            compact
              ? 'rounded bg-white px-2 py-1'
              : 'rounded-lg bg-white/90 px-2.5 py-1.5'
          }`}
        >
          <span className="truncate font-medium text-slate-800">
            {member.employeeName}
          </span>
          <span className="shrink-0 rounded bg-[#1e3a5f]/8 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#1e3a5f]">
            {member.employeeCode}
          </span>
        </li>
      ))}
    </ul>
  );
}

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
  isInReportingTeam?: boolean;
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
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileDetails, setProfileDetails] =
    useState<UserProfileDetails | null>(null);
  const [isLoadingProfile, setIsLoadingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');
  const profileContainerRef = useRef<HTMLDivElement>(null);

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
        isInReportingTeam: sessionUser.isInReportingTeam,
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

  useEffect(() => {
    setProfileOpen(false);
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!profileOpen) {
      return;
    }

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (
        profileContainerRef.current &&
        !profileContainerRef.current.contains(event.target as Node)
      ) {
        setProfileOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [profileOpen]);

  const activeEmployeeKey = user?.employeeCode || user?.userId || '';

  useEffect(() => {
    if (!activeEmployeeKey || (!profileOpen && !mobileMenuOpen)) {
      return;
    }

    const controller = new AbortController();
    setIsLoadingProfile(true);
    setProfileError('');

    fetch('/api/profile', { signal: controller.signal })
      .then(async (response) => {
        const data = (await response.json()) as {
          success?: boolean;
          message?: string;
          profile?: UserProfileDetails;
        };

        if (!response.ok || !data.success || !data.profile) {
          throw new Error(data.message ?? 'Unable to load profile details.');
        }

        setProfileDetails(data.profile);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setProfileError(
          err instanceof Error
            ? err.message
            : 'Unable to load reporting employees.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingProfile(false);
        }
      });

    return () => controller.abort();
  }, [activeEmployeeKey, mobileMenuOpen, profileOpen]);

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
  const isWeightEntryAllowed = Boolean(user.isInReportingTeam);
  const isReportingApprover = Boolean(user.isReportingOfficer);
  const isQuality = hasQualityRole(user.roles, user.roleIds);
  const isInstrumentation = hasInstrumentationRole(user.roles, user.roleIds);
  const activeProfile =
    profileDetails &&
    profileDetails.employeeCode.trim().toUpperCase() ===
      activeEmployeeKey.trim().toUpperCase()
      ? profileDetails
      : null;
  const employeeIdDisplay =
    activeProfile?.employeeCode || user.employeeCode || user.userId || '-';
  const emailDisplay =
    activeProfile?.email || user.email?.trim() || 'Not available';
  const departmentDisplay =
    activeProfile?.department || user.department || 'Employee Profile';
  const effectiveReportingName =
    activeProfile?.reportingName || user.reportingName;
  const effectiveReportingCode =
    activeProfile?.reportingEmployeeCode || user.reportingEmployeeCode;
  const reportingManagerDisplay =
    effectiveReportingName && effectiveReportingCode
      ? `${effectiveReportingName} (${effectiveReportingCode})`
      : effectiveReportingName || effectiveReportingCode || 'Not assigned';
  const assignedRoles = Array.from(
    new Set(
      (activeProfile?.roles && activeProfile.roles.length > 0
        ? activeProfile.roles
        : user.roles && user.roles.length > 0
          ? user.roles
          : user.role
            ? [user.role]
            : []
      )
        .map((role) => role.trim())
        .filter(Boolean),
    ),
  );
  const reportingTeamMembers = activeProfile?.reportingTeamMembers ?? [];
  const navItems = [
    ...(isWeightEntryAllowed || isAdmin
      ? [{ href: '/weight-entries', label: 'Weight Entries' }]
      : []),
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
  const homeHref = navItems[0]?.href ?? '/master-data';

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-transparent text-slate-900">
      <header className="sticky top-0 z-40 w-full border-b border-[#d5dde7] bg-gradient-to-r from-white/95 via-[#f9fbfd]/90 to-[#f2f6fb]/90 shadow-2xs backdrop-blur-md">
        <nav
          aria-label="Primary navigation"
          className="flex w-full items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8"
        >
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href={homeHref}
              aria-label={`Go to ${navItems[0]?.label ?? 'Master Data'} home`}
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
              <p className="hidden text-[11px] font-semibold uppercase tracking-[0.14em] text-[#1e3a5f]/80 sm:block">
                Shift Accountability
              </p>
              <h1 className="truncate text-sm font-semibold tracking-tight text-slate-900 sm:text-base">
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <div className="hidden items-center gap-2.5 md:flex">
              <div className="flex items-center gap-0.5 rounded-lg border border-slate-200/90 bg-gradient-to-b from-[#eff3f8] to-[#e7edf5] p-1">
                {navItems.map((item) => {
                  const isActive = pathname === item.href;

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={isActive ? 'page' : undefined}
                      className={`cursor-pointer whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
                        isActive
                          ? 'bg-gradient-to-b from-white to-[#f8fafc] text-[#1e3a5f] shadow-2xs ring-1 ring-[#d5dde7]'
                          : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            </div>

            <div
              ref={profileContainerRef}
              className="relative flex items-center md:border-l md:border-slate-200 md:pl-3"
            >
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setProfileOpen((open) => !open);
                }}
                aria-expanded={profileOpen}
                aria-haspopup="dialog"
                aria-controls="profile-details-popover"
                aria-label="View profile details"
                className={`group flex h-10 cursor-pointer items-center gap-2 rounded-full border px-1.5 transition-all duration-150 lg:h-9 lg:rounded-lg lg:px-2.5 ${
                  profileOpen
                    ? 'border-[#1e3a5f]/35 bg-gradient-to-b from-[#eef3f9] to-[#e5ecf5] shadow-2xs'
                    : 'border-slate-200/80 bg-gradient-to-b from-white to-[#f6f8fc] hover:border-[#1e3a5f]/30 hover:from-[#f8fafc] hover:to-[#edf2f8]'
                }`}
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#284c7a] to-[#162d4a] text-[11px] font-semibold text-white shadow-2xs">
                  {userInitials}
                </span>
                <span className="hidden max-w-[150px] text-left lg:block">
                  <span className="block truncate text-xs font-medium leading-tight text-slate-900">
                    {displayName}
                  </span>
                  <span className="block truncate font-mono text-[11px] leading-tight text-slate-500">
                    {[user.employeeCode, user.role].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={`h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform duration-150 ${
                    profileOpen ? 'rotate-180 text-[#1e3a5f]' : 'group-hover:text-slate-700'
                  }`}
                />
              </button>

              {profileOpen ? (
                <div
                  id="profile-details-popover"
                  role="dialog"
                  aria-label="User profile details"
                  className="fixed right-4 top-16 z-50 max-h-[calc(100dvh-5rem)] w-[min(24rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-[#d5dde7] bg-gradient-to-b from-white to-[#f6f8fc] shadow-xl ring-1 ring-slate-900/5 md:absolute md:right-0 md:top-full md:mt-2"
                >
                  <div className="flex items-start justify-between gap-3 border-b border-[#e2e8f0] bg-gradient-to-r from-[#f4f7fb] via-[#f8fafd] to-white px-4 py-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#284c7a] to-[#162d4a] text-sm font-semibold text-white shadow-xs">
                        {userInitials}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {displayName}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {departmentDisplay}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setProfileOpen(false)}
                      aria-label="Close profile details"
                      className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-200/60 hover:text-slate-700"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <dl className="space-y-3 p-4 text-xs">
                    <div className="flex items-start gap-2.5">
                      <Hash
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1e3a5f]"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          Employee ID
                        </dt>
                        <dd className="mt-0.5 font-mono font-semibold text-slate-900">
                          {employeeIdDisplay}
                        </dd>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5">
                      <Mail
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1e3a5f]"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          Email Address
                        </dt>
                        <dd className="mt-0.5 break-all font-medium text-slate-800">
                          {emailDisplay}
                        </dd>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5">
                      <UserCheck
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1e3a5f]"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          Reporting Manager
                        </dt>
                        <dd className="mt-0.5 font-medium text-slate-800">
                          {reportingManagerDisplay}
                        </dd>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 border-t border-slate-200/80 pt-3">
                      <ShieldCheck
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1e3a5f]"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          All Roles ({assignedRoles.length})
                        </dt>
                        <dd className="mt-1.5 flex flex-wrap gap-1.5">
                          {assignedRoles.length > 0 ? (
                            assignedRoles.map((roleItem) => (
                              <span
                                key={roleItem}
                                className="inline-flex items-center rounded-md border border-[#1e3a5f]/20 bg-gradient-to-b from-[#1e3a5f]/10 to-[#1e3a5f]/5 px-2 py-0.5 text-[11px] font-semibold text-[#1e3a5f]"
                              >
                                {roleItem}
                              </span>
                            ))
                          ) : (
                            <span className="text-slate-500">
                              No roles assigned
                            </span>
                          )}
                        </dd>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 border-t border-slate-200/80 pt-3">
                      <Users
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1e3a5f]"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <dt className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          <span>Reporting Employees</span>
                          {activeProfile ? (
                            <span className="rounded bg-[#1e3a5f]/8 px-1.5 py-0.5 font-mono text-[10px] text-[#1e3a5f]">
                              {reportingTeamMembers.length}
                            </span>
                          ) : null}
                        </dt>
                        <dd className="mt-1.5">
                          <ReportingTeamList
                            members={reportingTeamMembers}
                            hasLoaded={Boolean(activeProfile)}
                            isLoading={isLoadingProfile}
                            errorMessage={profileError}
                          />
                        </dd>
                      </div>
                    </div>
                  </dl>
                </div>
              ) : null}
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="hidden h-9 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors duration-150 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 md:inline-flex md:items-center"
            >
              Logout
            </button>

            <button
              type="button"
              onClick={() => {
                setProfileOpen(false);
                setMobileMenuOpen((open) => !open);
              }}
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
          </div>
        </nav>

        {mobileMenuOpen ? (
          <div
            id="mobile-nav-panel"
            className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-slate-200 bg-white px-4 py-3 md:hidden"
          >
            <div className="mb-3 rounded-lg border border-slate-200 bg-gradient-to-b from-[#f4f7fb] to-white px-3 py-2.5">
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#284c7a] to-[#162d4a] text-xs font-semibold text-white">
                  {userInitials}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {displayName}
                  </p>
                  <p className="truncate font-mono text-xs text-slate-500">
                    {[employeeIdDisplay, user.role].filter(Boolean).join(' · ')}
                  </p>
                </div>
              </div>
              <dl className="mt-2.5 space-y-1.5 border-t border-slate-200/70 pt-2 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Employee ID</dt>
                  <dd className="font-mono font-medium text-slate-900">
                    {employeeIdDisplay}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="shrink-0 text-slate-500">Email</dt>
                  <dd className="truncate text-right font-medium text-slate-800">
                    {emailDisplay}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="shrink-0 text-slate-500">Reporting Manager</dt>
                  <dd className="truncate text-right font-medium text-slate-800">
                    {reportingManagerDisplay}
                  </dd>
                </div>
                <div className="pt-1">
                  <dt className="text-slate-500">Roles</dt>
                  <dd className="mt-1 flex flex-wrap gap-1">
                    {assignedRoles.length > 0 ? (
                      assignedRoles.map((roleItem) => (
                        <span
                          key={roleItem}
                          className="inline-flex rounded border border-[#1e3a5f]/20 bg-[#1e3a5f]/8 px-1.5 py-0.5 text-[11px] font-semibold text-[#1e3a5f]"
                        >
                          {roleItem}
                        </span>
                      ))
                    ) : (
                      <span className="text-slate-500">No roles assigned</span>
                    )}
                  </dd>
                </div>
                <div className="border-t border-slate-200/70 pt-1.5">
                  <dt className="text-slate-500">
                    Reporting Employees
                    {activeProfile ? ` (${reportingTeamMembers.length})` : ''}
                  </dt>
                  <dd className="mt-1">
                    <ReportingTeamList
                      members={reportingTeamMembers}
                      hasLoaded={Boolean(activeProfile)}
                      isLoading={isLoadingProfile}
                      errorMessage={profileError}
                      compact
                    />
                  </dd>
                </div>
              </dl>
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
                        ? 'bg-gradient-to-r from-[#254773] to-[#193252] text-white'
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
