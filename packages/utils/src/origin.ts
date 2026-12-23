import { getEnvironment, isLocalhostSupported } from "./environment";
import { type SupportedLocale } from "./locale";
import { API_URL } from "./url";
import { formatUsageDataCookie } from "./usage-data";

const NEXT_DEFAULT_PORT = 3000;

function getScheme(domain: string): "http" | "https" {
  return domain.startsWith("localhost") ? "http" : "https";
}

/** Throws in a deployment that configures no base URL. */
export function getBaseUrl(): string {
  if (isLocalhostSupported() && process.env.PORTLESS_URL) {
    return process.env.PORTLESS_URL;
  }

  const domain = process.env.NEXT_PUBLIC_APP_DOMAIN;

  if (domain) {
    return `${getScheme(domain)}://${domain}`;
  }

  if (process.env.VERCEL_ENV === "preview" && process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }

  // `pnpm start` builds before Portless gives each server its URL, and Next.js sets `PORT` once one listens.
  if (isLocalhostSupported()) {
    return `http://localhost:${process.env.PORT || NEXT_DEFAULT_PORT}`;
  }

  throw new Error(
    "NEXT_PUBLIC_APP_DOMAIN environment variable is not set. " +
      "Please set it to your app domain (e.g., 'zoonk.com' or 'localhost:3000').",
  );
}

export function getAppProtocol(): "http" | "https" {
  return isLocalhostSupported() && !getBaseUrl().startsWith("https:") ? "http" : "https";
}

/** Why a login starts over: it waited too long, or it broke on our side. */
export type AuthLoginError = "expired" | "failed";

export const AUTH_LOGIN_USAGE_DATA_PARAM = "usageData";

export function buildAuthLoginUrl({
  callbackUrl,
  error = null,
  locale,
  shareUsageData = null,
}: {
  callbackUrl: string;
  error?: AuthLoginError | null;
  locale: SupportedLocale;
  shareUsageData?: boolean | null;
}): string {
  const authUrl = new URL("/auth/login", API_URL);
  authUrl.searchParams.set("locale", locale);
  authUrl.searchParams.set("redirectTo", callbackUrl);

  if (error) {
    authUrl.searchParams.set("error", error);
  }

  if (shareUsageData !== null) {
    authUrl.searchParams.set(AUTH_LOGIN_USAGE_DATA_PARAM, formatUsageDataCookie(shareUsageData));
  }

  return authUrl.toString();
}

/** Where someone enters the code mailed for a company's page (`codeId`), which signs them in too. */
export function buildClaimCodeUrl({
  callbackUrl,
  codeId,
  locale,
}: {
  callbackUrl: string;
  codeId: string;
  locale: SupportedLocale;
}): string {
  const url = new URL(`/auth/${locale}/claim`, API_URL);
  url.searchParams.set("code", codeId);
  url.searchParams.set("redirectTo", callbackUrl);
  return url.toString();
}

const ZOONK_DOMAINS = ["zoonk.com", "zoonk.dev", "zoonk.app"];

const LOCAL_DEVELOPMENT_HOSTS = ["localhost:*", "*.localhost", "*.localhost:*"];

export function getAllowedHosts(): string[] {
  return [
    ...ZOONK_DOMAINS.flatMap((domain) => [domain, `*.${domain}`]),
    ...(isLocalhostSupported() ? LOCAL_DEVELOPMENT_HOSTS : []),
    ...(getEnvironment() === "production" ? [] : ["*-zoonk.vercel.app"]),
  ];
}

function getExactOrigin(origin: string): URL | null {
  try {
    const url = new URL(origin);

    return url.origin === origin ? url : null;
  } catch {
    return null;
  }
}

function isDomainOrSubdomain(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

function isLocalDevelopmentHostname(hostname: string): boolean {
  return hostname === "localhost" || hostname.endsWith(".localhost");
}

export function getDevelopmentTrustedOrigins(): string[] {
  if (!isLocalhostSupported()) {
    return [];
  }

  return LOCAL_DEVELOPMENT_HOSTS.flatMap((host) => [`http://${host}`, `https://${host}`]);
}

export function isCorsAllowedOrigin(origin: string): boolean {
  const url = getExactOrigin(origin);

  if (!url) {
    return false;
  }

  if (
    url.protocol === "https:" &&
    ZOONK_DOMAINS.some((domain) => isDomainOrSubdomain(url.hostname, domain))
  ) {
    return true;
  }

  const isLocalProtocol = url.protocol === "http:" || url.protocol === "https:";
  const hasRequiredLocalhostPort = url.hostname !== "localhost" || Boolean(url.port);

  if (
    isLocalhostSupported() &&
    isLocalProtocol &&
    hasRequiredLocalhostPort &&
    isLocalDevelopmentHostname(url.hostname)
  ) {
    return true;
  }

  // Production servers reject Vercel preview origins to prevent
  // untested preview deployments from making requests to production.
  const isAllowedVercelPreview =
    getEnvironment() !== "production" &&
    url.protocol === "https:" &&
    url.hostname.endsWith("-zoonk.vercel.app");

  return isAllowedVercelPreview;
}
