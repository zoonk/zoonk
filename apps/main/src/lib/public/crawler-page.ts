import { type Missing } from "@/data/catalog/resolve-catalog-route";
import { permanentRedirect } from "@zoonk/learner-web/i18n/navigation";
import { type JsonLdObject, serializeJsonLd } from "@zoonk/ui/components/json-ld";
import { escapeHtml } from "@zoonk/utils/escape-html";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getBaseUrl } from "@zoonk/utils/origin";

type Markup = { markup: string };
type Value = Markup | string | readonly (Markup | string)[];

function write(value: Value): string {
  if (typeof value === "string") {
    return escapeHtml(value);
  }

  return "markup" in value ? value.markup : value.map((item) => write(item)).join("");
}

/** Every value is escaped unless it was made here, so a lesson's words can't add markup. */
export function html(strings: TemplateStringsArray, ...values: Value[]): Markup {
  return {
    markup: strings.reduce((page, text, index) => {
      const value = values[index - 1];
      return `${page}${value === undefined ? "" : write(value)}${text}`;
    }),
  };
}

export function htmlLink({ name, url }: { name: string; url: string }): Markup {
  return html`<a href="${url}">${name}</a>`;
}

/** What a page tells search engines about itself, the same in both of its versions. */
export type PageHead = {
  alternates: { canonical: string };
  description: string;
  openGraph: { images: { alt: string; height: number; url: string; width: number }[] };
  robots: { follow: boolean; index: boolean };
  title: string;
};

/** Nothing in it runs or loads anything. */
const CONTENT_SECURITY_POLICY =
  "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'";

const STYLE =
  "body{font:1rem/1.5 system-ui,sans-serif;margin:0 auto;max-width:40rem;padding:2rem 1.5rem}";

/**
 * A Library page for a crawler or an assistant: the words and links a person gets, whole in the HTML
 * and without the design, which those readers never run. They read each page once, so nothing is kept.
 */
export function crawlerPage({
  body,
  head,
  jsonLd,
  language,
}: {
  body: Markup;
  head: PageHead;
  jsonLd: JsonLdObject[];
  language: string;
}): Response {
  const title = `${head.title} | Zoonk`;
  const robots = `${head.robots.index ? "index" : "noindex"}, ${head.robots.follow ? "follow" : "nofollow"}`;

  const page = html`<!doctype html>
    <html lang="${language}">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>${title}</title>
        <meta name="description" content="${head.description}" />
        <meta name="robots" content="${robots}" />
        <link rel="canonical" href="${head.alternates.canonical}" />
        <meta property="og:title" content="${title}" />
        <meta property="og:description" content="${head.description}" />
        <meta name="twitter:card" content="summary_large_image" />
        ${head.openGraph.images.map(
          ({ alt, height, url, width }) =>
            html`<meta property="og:image" content="${new URL(url, getBaseUrl()).toString()}" />
              <meta property="og:image:width" content="${String(width)}" />
              <meta property="og:image:height" content="${String(height)}" />
              <meta property="og:image:alt" content="${alt}" />`,
        )}${jsonLd.map(
          (item) =>
            html`<script type="application/ld+json">${{ markup: serializeJsonLd(item) }}</script>`,
        )}
        <style>${{ markup: STYLE }}</style>
      </head>
      <body>
        ${body}
      </body>
    </html>`;

  return new Response(page.markup, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Security-Policy": CONTENT_SECURITY_POLICY,
      "Content-Type": "text/html; charset=utf-8",
    },
  });
}

/** The status of a page that's gone or moved, which a streamed page can't send. */
export function missingCrawlerPage({
  locale,
  route,
}: {
  locale: SupportedLocale;
  route: Missing;
}): Response {
  return route.kind === "redirect"
    ? permanentRedirect({ href: route.href, locale })
    : new Response(null, { status: 404 });
}
