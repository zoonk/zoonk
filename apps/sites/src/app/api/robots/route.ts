import { getRequestSite } from "@zoonk/core/brands/sites/get-site";

const RULES = ["User-agent: *", "Disallow: /learn/", "Disallow: /login", "Disallow: /v1/"];

/** A page nobody has claimed answers like an address no company has. */
export async function GET() {
  const site = await getRequestSite();

  if (!site?.claimed) {
    return new Response(null, { status: 404 });
  }

  const lines = [...RULES, `Sitemap: https://${site.canonicalHost}/sitemap.xml`, ""];

  return new Response(lines.join("\n"), {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
