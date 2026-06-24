import type { ReactNode } from "react";
import { createContext, useEffect, useState } from "react";

import { clearToken, getStoredToken, persistToken } from "../lib/storage";
import type { LoginPayload, RegisterPayload, Utilisateur } from "../types/api";
import { authApi } from "../services/api";

interface AuthContextValue {
  user: Utilisateur | null;
  token: string | null;
  isBooting: boolean;
  isAdmin: boolean;
  hasRole: (role: string) => boolean;
  login: (payload: LoginPayload) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

function normalizeRoles(value: unknown, fallback: string[] = []) {
  if (!Array.isArray(value)) {
    return fallback;
  }

  const roles = value
    .map((role) => {
      if (typeof role === "string") {
        return role;
      }

      if (
        role &&
        typeof role === "object" &&
        "nom" in role &&
        typeof role.nom === "string"
      ) {
        return role.nom;
      }

      return null;
    })
    .filter((role): role is string => Boolean(role));

  return roles.length ? roles : fallback;
}

function extractRolesFromToken(token: string | null) {
  if (!token || typeof globalThis.atob !== "function") {
    return [];
  }

  try {
    const [, payload] = token.split(".");
    if (!payload) {
      return [];
    }

    const normalizedPayload = payload
      .replace(/-/g, "+")
      .replace(/_/g, "/")
      .padEnd(Math.ceil(payload.length / 4) * 4, "=");
    const decodedPayload = globalThis.atob(normalizedPayload);
    const claims = JSON.parse(decodedPayload) as { roles?: unknown };
    return normalizeRoles(claims.roles);
  } catch {
    return [];
  }
}

function normalizeUser(user: Utilisateur, fallbackRoles: string[] = []) {
  const roles = normalizeRoles((user as { roles?: unknown }).roles, fallbackRoles);

  return {
    ...user,
    roles: roles.length ? roles : ["particulier"],
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(getStoredToken());
  const [user, setUser] = useState<Utilisateur | null>(null);
  const [isBooting, setIsBooting] = useState(true);

  function hasRole(role: string) {
    return user?.roles?.includes(role) ?? false;
  }

  const isAdmin = hasRole("admin");

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      if (!token) {
        if (active) {
          setUser(null);
          setIsBooting(false);
        }
        return;
      }

      try {
        const currentUser = await authApi.me();
        if (active) {
          setUser(normalizeUser(currentUser, extractRolesFromToken(token)));
        }
      } catch {
        clearToken();
        if (active) {
          setToken(null);
          setUser(null);
        }
      } finally {
        if (active) {
          setIsBooting(false);
        }
      }
    }

    setIsBooting(true);
    bootstrap();

    return () => {
      active = false;
    };
  }, [token]);

  async function refreshUser() {
    const currentUser = await authApi.me();
    setUser(normalizeUser(currentUser, extractRolesFromToken(token)));
  }

  async function login(payload: LoginPayload) {
    const response = await authApi.login(payload);
    persistToken(response.token);
    setToken(response.token);

    const currentUser = await authApi.me();
    setUser(normalizeUser(currentUser, extractRolesFromToken(response.token)));
  }

  async function register(payload: RegisterPayload) {
    await authApi.register(payload);
    await login({
      email: payload.email,
      mot_de_passe: payload.mot_de_passe,
    });
  }

  function logout() {
    clearToken();
    setToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isBooting,
        isAdmin,
        hasRole,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
