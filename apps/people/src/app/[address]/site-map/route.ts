import { getUrl } from "@/lib/page-metadata";
import { readAddress } from "@/lib/read-address";
import { listTabs } from "@/lib/tabs";
import { UNLISTED_ADDRESS } from "@/lib/unlisted";
import { escapeHtml } from "@zoonk/utils/escape-html";

export function generateStaticParams() {
  return [{ address: UNLISTED_ADDRESS }];
}

export async function GET(_request: Request, { params }: RouteContext<"/[address]/site-map">) {
  const { address } = await params;
  const person = (await readAddress(address))?.person;

  if (!person?.isSearchable) {
    return new Response(null, { status: 404 });
  }

  const paths = new Set([
    "/",
    ...listTabs(person).map(({ href }) => href),
    ...person.projects.map(({ id }) => `/projects/${id}`),
  ]);

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...[...paths].map((path) => `<url><loc>${escapeHtml(getUrl(person, path))}</loc></url>`),
    "</urlset>",
  ].join("\n");

  return new Response(xml, { headers: { "content-type": "application/xml; charset=utf-8" } });
}
