import { getUrl } from "@/lib/page-metadata";
import { readAddress } from "@/lib/read-address";
import { UNLISTED_HOST } from "@/lib/unlisted";

export function generateStaticParams() {
  return [{ host: UNLISTED_HOST }];
}

/** Crawlers may read a page that asks not to be listed: `noindex` is on the page, so they have to. */
export async function GET(_request: Request, { params }: RouteContext<"/[host]/crawler-rules">) {
  const { host } = await params;
  const person = (await readAddress(host))?.person;
  const sitemap = person?.isSearchable ? [`Sitemap: ${getUrl(person, "/sitemap.xml")}`] : [];

  return new Response(["User-agent: *", "Allow: /", ...sitemap, ""].join("\n"), {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
