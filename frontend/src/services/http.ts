import { getStoredToken } from "../lib/storage";

function getDefaultApiUrl() {
  if (typeof window === "undefined") {
    return "http://localhost:8081/api";
  }

  const hostname = window.location.hostname || "localhost";
  return `http://${hostname}:8081/api`;
}

function getRuntimeOrigin() {
  if (typeof window === "undefined") {
    return "http://localhost:8081";
  }

  return window.location.origin;
}

function normalizeApiUrl(value: string) {
  const rawValue = value.trim() || getDefaultApiUrl();
  const baseUrl = new URL(rawValue, getRuntimeOrigin());
  const normalizedPath = baseUrl.pathname.replace(/\/+$/, "");

  if (!normalizedPath.endsWith("/api")) {
    baseUrl.pathname = `${normalizedPath || ""}/api`;
  }

  return baseUrl.toString().replace(/\/+$/, "");
}

const API_URL = normalizeApiUrl(import.meta.env.VITE_API_URL || getDefaultApiUrl());

export function buildAssetUrl(path?: string | null) {
  if (!path) {
    return "";
  }

  if (/^https?:\/\//i.test(path)) {
    return path;
  }

  const apiOrigin = new URL(API_URL, getRuntimeOrigin()).origin;
  return `${apiOrigin}${path.startsWith("/") ? path : `/${path}`}`;
}

type QueryValue = string | number | boolean | null | undefined;

interface RequestOptions extends Omit<RequestInit, "body"> {
  auth?: boolean;
  body?: unknown;
  query?: Record<string, QueryValue>;
}

export class ApiError extends Error {
  status: number;
  details: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

function buildUrl(path: string, query?: Record<string, QueryValue>) {
  const url = new URL(`${API_URL}${path}`, getRuntimeOrigin());

  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    });
  }

  return url.toString();
}

function extractMessage(payload: unknown, fallback: string) {
  if (payload && typeof payload === "object") {
    if ("error" in payload && typeof payload.error === "string") {
      return payload.error;
    }

    if ("message" in payload && typeof payload.message === "string") {
      return payload.message;
    }
  }

  return fallback;
}

async function request<T>(path: string, options: RequestOptions = {}) {
  const { auth = true, body, headers, query, ...rest } = options;
  const finalHeaders = new Headers(headers || {});

  if (body !== undefined && !(body instanceof FormData)) {
    finalHeaders.set("Content-Type", "application/json");
  }

  if (auth) {
    const token = getStoredToken();
    if (token) {
      finalHeaders.set("Authorization", `Bearer ${token}`);
    }
  }

  const url = buildUrl(path, query);

  let response: Response;
  try {
    response = await fetch(url, {
      ...rest,
      headers: finalHeaders,
      body:
        body === undefined
          ? undefined
          : body instanceof FormData
            ? body
            : JSON.stringify(body),
    });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(
        `Impossible de joindre l'API (${url}). Verifie que le backend tourne et que VITE_API_URL est correcte.`,
      );
    }
    throw error;
  }

  const raw = await response.text();
  const payload = raw ? safeParseJson(raw) : null;

  if (!response.ok) {
    throw new ApiError(
      extractMessage(payload, response.statusText),
      response.status,
      payload,
    );
  }

  return payload as T;
}

function safeParseJson(raw: string) {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

export function extractErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    return error.message;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "Une erreur inattendue est survenue.";
}

export function get<T>(path: string, options?: Omit<RequestOptions, "method">) {
  return request<T>(path, { ...options, method: "GET" });
}

export function post<T>(path: string, options?: Omit<RequestOptions, "method">) {
  return request<T>(path, { ...options, method: "POST" });
}

export function put<T>(path: string, options?: Omit<RequestOptions, "method">) {
  return request<T>(path, { ...options, method: "PUT" });
}

export function del<T>(path: string, options?: Omit<RequestOptions, "method">) {
  return request<T>(path, { ...options, method: "DELETE" });
}
