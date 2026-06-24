export type AppRole = "admin" | "salarie" | "professionnel" | "artisan" | "particulier";

export function hasAnyRole(
  hasRole: (role: string) => boolean,
  roles: AppRole[],
) {
  return roles.some((role) => hasRole(role));
}

export function isMemberRole(hasRole: (role: string) => boolean) {
  return hasAnyRole(hasRole, ["particulier", "professionnel", "artisan"]);
}

export function isProfessionalRole(hasRole: (role: string) => boolean) {
  return hasAnyRole(hasRole, ["professionnel", "artisan"]);
}

export function isStaffRole(hasRole: (role: string) => boolean) {
  return hasAnyRole(hasRole, ["admin", "salarie"]);
}
