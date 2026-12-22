import { API_URL } from "@zoonk/utils/url";

/**
 * The app's own origin where its proxy forwards `/v1`: on a company's site, and on a preview (which
 * Vercel's custom environments also report as), whose API is protected.
 */
export function getBrowserApiUrl(): string {
  const throughApp =
    process.env.API_ON_OWN_ORIGIN === "true" || process.env.NEXT_PUBLIC_VERCEL_ENV === "preview";

  if (throughApp && globalThis.location !== undefined) {
    return globalThis.location.origin;
  }

  return API_URL;
}
