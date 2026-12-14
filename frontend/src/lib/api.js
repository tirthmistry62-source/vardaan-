import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
export const API = `${BACKEND_URL}/api`;

export const api = axios.create({ baseURL: API });

function isPublicAuthRequest(url = "") {
  let path = String(url).split("?")[0];
  try {
    path = new URL(path, BACKEND_URL || window.location.origin).pathname;
  } catch {
    // Keep the original path for relative API URLs.
  }
  return (
    /\/auth\//.test(path) ||
    /\/(?:parent|doctor)\/(?:login|register)\/?$/.test(path)
  );
}

function tokenIsExpired(token) {
  try {
    const payload = token.split(".")[1];
    if (!payload) return true;
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const claims = JSON.parse(window.atob(padded));
    return (
      typeof claims.exp !== "number" ||
      claims.exp * 1000 <= Date.now() + 30_000
    );
  } catch {
    return true;
  }
}

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("vax_token");
  const role = localStorage.getItem("vax_role");
  config.__vaxRole = role;
  if (token && !isPublicAuthRequest(config.url)) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const request = error?.config;
    const sentBearer = Boolean(
      request?.headers?.Authorization || request?.headers?.authorization
    );
    if (
      error?.response?.status === 401 &&
      sentBearer &&
      !isPublicAuthRequest(request?.url)
    ) {
      const role = request.__vaxRole || localStorage.getItem("vax_role");
      clearSession();
      const loginPath = role === "doctor" ? "/doctor/login" : "/parent/login";
      if (window.location.pathname !== loginPath) {
        window.location.replace(loginPath);
      }
    }
    return Promise.reject(error);
  }
);

export function setSession({ token, role, user }) {
  localStorage.setItem("vax_token", token);
  localStorage.setItem("vax_role", role);
  localStorage.setItem("vax_user", JSON.stringify(user));
}

export function getSession() {
  const token = localStorage.getItem("vax_token");
  const role = localStorage.getItem("vax_role");
  const userRaw = localStorage.getItem("vax_user");
  if (!token || !role) return null;
  if (!["parent", "doctor"].includes(role) || tokenIsExpired(token)) {
    clearSession();
    return null;
  }
  try {
    return { token, role, user: userRaw ? JSON.parse(userRaw) : null };
  } catch {
    return { token, role, user: null };
  }
}

export function clearSession() {
  localStorage.removeItem("vax_token");
  localStorage.removeItem("vax_role");
  localStorage.removeItem("vax_user");
}
