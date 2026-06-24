const TOKEN_KEY = "upcycleconnect.token";

export function getStoredToken() {
  return window.localStorage.getItem(TOKEN_KEY);
}

export function persistToken(token: string) {
  window.localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  window.localStorage.removeItem(TOKEN_KEY);
}
