import type { Utilisateur } from "../types/api";

export type AccountKind = "admin" | "professionnel" | "particulier" | "salarie";

export function isProfessionalRoles(roles?: string[]) {
  return roles?.some((role) => role === "professionnel" || role === "artisan") ?? false;
}

export function isParticulierRoles(roles?: string[]) {
  return roles?.includes("particulier") ?? false;
}

export function getAccountKind(user: Utilisateur | null): AccountKind {
  const roles = user?.roles || [];

  if (roles.includes("admin")) {
    return "admin";
  }

  if (isProfessionalRoles(roles)) {
    return "professionnel";
  }

  if (roles.includes("salarie")) {
    return "salarie";
  }

  return "particulier";
}

export function getAccountLabel(user: Utilisateur | null) {
  const kind = getAccountKind(user);

  if (kind === "professionnel") {
    return "Compte professionnel";
  }

  if (kind === "admin") {
    return "Compte administrateur";
  }

  if (kind === "salarie") {
    return "Compte salarie";
  }

  return "Compte particulier";
}
