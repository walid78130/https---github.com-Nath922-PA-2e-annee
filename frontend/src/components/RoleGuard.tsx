import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";

import { useAuth } from "../hooks/useAuth";

interface RoleGuardProps {
  allowedRoles: string[];
  children: ReactNode;
}

export default function RoleGuard({ allowedRoles, children }: RoleGuardProps) {
  const { hasRole } = useAuth();

  const isAllowed = allowedRoles.some((role) => hasRole(role));
  if (!isAllowed) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
