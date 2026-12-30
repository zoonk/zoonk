import { isValidLocale } from "./locale";

function getDefaultApiUrl(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }

  if (process.env.NODE_ENV === "development") {
    return "http://localhost:4000";
  }

  if (process.env.VERCEL_ENV === "preview" && process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }

  if (process.env.VERCEL_ENV !== "production") {
    return "https://api.zoonk.dev";
  }

  return "https://api.zoonk.com";
}

export const API_URL = getDefaultApiUrl();
export const BLOG_URL = "https://blog.zoonk.com";
export const SITE_URL = "https://www.zoonk.com";
export const BRANDS_URL = "https://brands.zoonk.com";

/** Where a company's AI sends a team with no plan: OpenAI's directory forbids linking to a page that starts a subscription. */
export const BRANDS_PRICING_URL = `${BRANDS_URL}/pricing`;

/** Where a company's team signs in without naming their page. */
export const BRAND_LOGIN_URL = "https://www.zoonk.app/login";

/** Server-only: read at runtime, so development and E2E point it at their own main app. */
function getDefaultMainUrl(): string {
  if (process.env.MAIN_APP_URL) {
    return process.env.MAIN_APP_URL;
  }

  if (process.env.NODE_ENV === "development") {
    return "http://localhost:3000";
  }

  return SITE_URL;
}

export const MAIN_URL = getDefaultMainUrl();

/** Server-only, read at runtime like `MAIN_URL`. */
function getDefaultAdminUrl(): string {
  if (process.env.ADMIN_APP_URL) {
    return process.env.ADMIN_APP_URL;
  }

  if (process.env.NODE_ENV === "development") {
    return "http://localhost:3200";
  }

  return "https://admin.zoonk.com";
}

export const ADMIN_URL = getDefaultAdminUrl();

/** A link for the current reader, including English. Shared links omit the language. */
export function getMainPageUrl({ locale, path }: { locale: string; path: string }): string {
  const prefix = isValidLocale(locale) ? `/${locale}` : "";
  return new URL(`${prefix}${path}`, MAIN_URL).toString();
}

/** What a company agrees to when it claims its page or subscribes, for the current reader. */
export function getCompanyTermsUrl(locale: string): string {
  const prefix = isValidLocale(locale) ? `/${locale}` : "";
  return new URL(`${prefix}/terms`, BRANDS_URL).toString();
}

export const APP_STORE_ID = "6765759939";
export const APP_STORE_URL = `https://apps.apple.com/app/id${APP_STORE_ID}`;
export const GOOGLE_PLAY_URL = "https://play.google.com/store/apps/details?id=com.zoonk";

export const APPLE_SUBSCRIPTIONS_URL = "https://apps.apple.com/account/subscriptions";

export const GOOGLE_PLAY_SUBSCRIPTIONS_URL = "https://play.google.com/store/account/subscriptions";
