import { siteTag } from "@zoonk/core/cache/tags";

/**
 * Keeps an answer near visitors until the company's page changes. Not on a preview, where every
 * company has the same address.
 */
export function keepAtEdge({
  organizationId,
  seconds,
}: {
  organizationId: string;
  seconds: number;
}): Record<string, string> {
  return process.env.VERCEL_ENV === "preview"
    ? {}
    : {
        "Vercel-CDN-Cache-Control": `public, max-age=${seconds}`,
        "Vercel-Cache-Tag": siteTag(organizationId),
      };
}
