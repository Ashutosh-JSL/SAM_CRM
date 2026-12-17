export const masterRoles = ['Admin', 'Incharge', 'Approval'] as const;

export const QUALITY_ROLE_ID = 5;
export const INSTRUMENTATION_ROLE_ID = 6;

export type MasterRole = (typeof masterRoles)[number];

export function hasRole(
  roles: string[] | null | undefined,
  role: MasterRole,
) {
  return roles?.some((userRole) => userRole === role) ?? false;
}

function hasRoleIdOrName(
  roles: string[] | null | undefined,
  roleIds: number[] | null | undefined,
  targetRoleId: number,
  acceptedNames: string[],
) {
  if (roleIds?.includes(targetRoleId)) {
    return true;
  }

  const normalizedNames = new Set(
    acceptedNames.map((name) => name.trim().toLowerCase()),
  );
  return (
    roles?.some((userRole) =>
      normalizedNames.has(userRole.trim().toLowerCase()),
    ) ?? false
  );
}

export function hasQualityRole(
  roles: string[] | null | undefined,
  roleIds?: number[] | null | undefined,
) {
  return hasRoleIdOrName(roles, roleIds, QUALITY_ROLE_ID, ['quality']);
}

export function hasInstrumentationRole(
  roles: string[] | null | undefined,
  roleIds?: number[] | null | undefined,
) {
  return hasRoleIdOrName(roles, roleIds, INSTRUMENTATION_ROLE_ID, [
    'instrumentation',
    'instrumentation team',
  ]);
}

export function isMasterRole(value: string | null | undefined): value is MasterRole {
  return masterRoles.some((role) => role === value);
}
