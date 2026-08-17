export const masterRoles = ['Admin', 'Incharge', 'Approval'] as const;

export type MasterRole = (typeof masterRoles)[number];

export function hasRole(
  roles: string[] | null | undefined,
  role: MasterRole,
) {
  return roles?.some((userRole) => userRole === role) ?? false;
}

export function isMasterRole(value: string | null | undefined): value is MasterRole {
  return masterRoles.some((role) => role === value);
}
