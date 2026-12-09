import { appPathname, appUrl } from "./app-url";
import { post } from "./api";

// Navigation hints only: identity and authorization remain server-side. Keep
// them in this tab and mount, never alongside invitations or recovery tokens.
const key = (part: string) => `meetloom.oidc.${part}:${appUrl("/")}`;
const RETURN_LIFETIME_MS = 10 * 60 * 1000;
let blockedInPage = false;

function localSignInRequested() {
  const query = new URLSearchParams(location.search);
  return query.has("authError") || query.get("auth") === "local";
}

/** Claims the single automatic attempt before any request or navigation.
 * Missing storage leaves automatic sign-in off; manual sign-in still works. */
export function automaticOidcSignInAllowed() {
  if (blockedInPage || localSignInRequested()) return false;
  try {
    return sessionStorage.getItem(key("blocked")) === null;
  } catch {
    return false;
  }
}

export function beginOidcSignIn(automatic = false) {
  if (automatic && !automaticOidcSignInAllowed()) return false;
  try {
    blockedInPage = true;
    sessionStorage.setItem(key("blocked"), "attempted");
    sessionStorage.removeItem(key("return"));
    return true;
  } catch {
    blockedInPage = true;
    return !automatic;
  }
}

/** Automatic and manual sign-in use the same protected POST and URL check. */
export async function oidcSignInUrl(invalidProviderMessage: string) {
  const result = await post<{ url: string }>("/auth/oidc/start");
  const url = new URL(result.url);
  if (url.protocol !== "https:") throw new Error(invalidProviderMessage);
  return url.href;
}

/** An explicit logout must not immediately sign in again using the IdP's
 * still-active session, including after a reload of this tab. */
export function suppressAutomaticOidcSignIn() {
  blockedInPage = true;
  try {
    sessionStorage.setItem(key("blocked"), "signed-out");
    sessionStorage.removeItem(key("return"));
  } catch {
    /* The in-page guard still applies when site data is unavailable. */
  }
}

/** A failed callback or the explicit local-access URL discards a pending
 * destination without re-enabling automatic sign-in. */
export function discardFailedOidcReturn() {
  if (localSignInRequested()) suppressAutomaticOidcSignIn();
}

function privateAppPath(value: string) {
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\"))
    return null;
  const url = new URL(value, location.origin);
  const path = appPathname(url.pathname);
  if (
    url.origin !== location.origin ||
    appUrl(path) !== url.pathname ||
    !/^(?:\/|\/session\/[^/]+\/?|\/account(?:\/[a-z-]+)?\/?)$/.test(path)
  )
    return null;
  return `${url.pathname}${url.search}${url.hash}`;
}

/** The backend callback returns to the mount root. Remember only a validated
 * private page, once the start request has supplied a usable provider URL. */
export function rememberOidcReturn() {
  const url = new URL(location.href);
  url.searchParams.delete("authError");
  url.searchParams.delete("auth");
  const path = privateAppPath(`${url.pathname}${url.search}${url.hash}`);
  if (!path) return;
  try {
    sessionStorage.setItem(
      key("return"),
      JSON.stringify({ path, at: Date.now() }),
    );
  } catch {
    /* Manual sign-in remains available without site data. */
  }
}

/** Called only after the server confirms the signed-in account. Clear before
 * parsing or navigating, so stale or edited site data cannot cause a loop. */
export function takeOidcReturn() {
  try {
    const stored = sessionStorage.getItem(key("return"));
    sessionStorage.removeItem(key("return"));
    if (!stored || localSignInRequested()) return null;
    const value: unknown = JSON.parse(stored);
    if (!value || typeof value !== "object") return null;
    const { path, at } = value as Record<string, unknown>;
    if (
      typeof path !== "string" ||
      typeof at !== "number" ||
      Date.now() < at ||
      Date.now() - at > RETURN_LIFETIME_MS
    )
      return null;
    const target = privateAppPath(path);
    if (target && sessionStorage.getItem(key("blocked")) === "attempted") {
      sessionStorage.removeItem(key("blocked"));
      blockedInPage = false;
    }
    return target;
  } catch {
    return null;
  }
}
