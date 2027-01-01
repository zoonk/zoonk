import { getSafeAppRelativePath } from "@zoonk/core/auth/ott-redirect";
import { canLoginStateFinish } from "@zoonk/core/auth/ott-state";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { isCorsAllowedOrigin } from "@zoonk/utils/origin";

export function readRedirectTo(value?: string | string[]): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

export function readRedirectToParam(searchParams: URLSearchParams): string | null {
  const values = searchParams.getAll("redirectTo");
  return readRedirectTo(values.length === 1 ? values[0] : values);
}

function withRedirectTo<Path extends string>(path: Path, redirectTo: string | null) {
  if (!redirectTo) {
    return path;
  }

  return `${path}?${new URLSearchParams({ redirectTo }).toString()}` as const;
}

type AuthPageTarget = { locale: SupportedLocale; redirectTo: string | null };

export function getCallbackHref(redirectTo: string | null) {
  return withRedirectTo("/auth/callback", redirectTo);
}

export function getSetupHref({ locale, redirectTo }: AuthPageTarget) {
  return withRedirectTo(`/auth/${locale}/setup`, redirectTo);
}

export function getPasskeyHref({ locale, redirectTo }: AuthPageTarget) {
  return withRedirectTo(`/auth/${locale}/passkey`, redirectTo);
}

export function getLoginHref({ locale, redirectTo }: AuthPageTarget) {
  return withRedirectTo(`/auth/${locale}/login`, redirectTo);
}

/** Without a page's language in its path, a browser that's already signed in goes on without the form. */
export function getResumedLoginHref({ locale, redirectTo }: AuthPageTarget) {
  return `/auth/login?${new URLSearchParams({ locale, ...(redirectTo && { redirectTo }) }).toString()}` as const;
}

export function getOtpHref({ codeId, locale, redirectTo }: AuthPageTarget & { codeId: string }) {
  const params = new URLSearchParams({ code: codeId });

  if (redirectTo) {
    params.set("redirectTo", redirectTo);
  }

  return `/auth/${locale}/otp?${params.toString()}` as const;
}

/** Whether an app started this login too long ago for its callback to accept it. */
export function isExpiredLogin(redirectTo: string | null): boolean {
  if (!redirectTo || !URL.canParse(redirectTo)) {
    return false;
  }

  const { pathname, searchParams } = new URL(redirectTo);
  return pathname === "/auth/callback" && !canLoginStateFinish(searchParams.get("state"));
}

/** The page a sign-in ends on, for whoever goes back to it before signing in. Null outside our apps. */
export function getReturnPageUrl(redirectTo: string | null) {
  if (!redirectTo || !URL.canParse(redirectTo)) {
    return null;
  }

  const { host, origin, protocol, searchParams } = new URL(redirectTo);
  const path = getSafeAppRelativePath(searchParams.get("next"));

  return path && isCorsAllowedOrigin(origin)
    ? (`${protocol.replace(":", "")}://${host}${path}` as const)
    : null;
}

const TEAM_PAGE = /^(?:\/[a-z]{2})?\/(?:claim|dashboard|setup)(?:[/?]|$)/u;

/** Whether a sign-in goes back to where a company's team sets up and runs its academy. */
export function isTeamReturn(redirectTo: string | null): boolean {
  const page = getReturnPageUrl(redirectTo);
  return page !== null && TEAM_PAGE.test(page.slice(new URL(page).origin.length));
}

export function getUntrustedOriginHref(locale: SupportedLocale) {
  return `/auth/${locale}/untrusted-origin` as const;
}
