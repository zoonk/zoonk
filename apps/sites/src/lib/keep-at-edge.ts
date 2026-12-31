import { siteTag } from "@zoonk/core/cache/tags";

/**
 * Keeps an answer near visitors until the company's page changes. On a preview every company has the
 * same address, and a cookie says whose it is.
 */
export function keepAtEdge({
  organizationId,
  seconds,
}: {
  organizationId: string;
  seconds: number;
}): Record<string, string> {
  return {
    "Vercel-CDN-Cache-Control": `public, max-age=${seconds}`,
    "Vercel-Cache-Tag": siteTag(organizationId),
    ...(process.env.VERCEL_ENV === "preview" && { Vary: "Cookie" }),
  };
}
