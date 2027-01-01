import { type NextConfig } from "next";
import {
  MARKDOWN_FOLDER,
  MARKDOWN_TYPE,
  type MarkdownPage,
  type MarkdownSite,
  getPages,
} from "./site";

type Rewrite = Awaited<ReturnType<NonNullable<NextConfig["rewrites"]>>>;
type Headers = Awaited<ReturnType<NonNullable<NextConfig["headers"]>>>;
type BeforeFiles = NonNullable<Exclude<Rewrite, unknown[]>["beforeFiles"]>;

/**
 * An agent asks for Markdown in `Accept`; a browser never names it. One that puts HTML first, by
 * order or by weight, or refuses Markdown, gets the page. So does Next.js's own navigation.
 */
const ASKS_FOR_MARKDOWN = {
  has: [{ key: "accept", type: "header" as const, value: "(.*)text/markdown(.*)" }],
  missing: [
    { key: "rsc", type: "header" as const },
    ...[
      "(.*)text/html[^,]*,(.*)text/markdown(.*)",
      "(.*)text/markdown *; *q=0[.0]*",
      "(.*)text/markdown *; *q=0[.0]* *,(.*)",
      "(.*)text/markdown *; *q=0(.*)text/html *",
      "(.*)text/markdown *; *q=0(.*)text/html *,(.*)",
    ].map((value) => ({ key: "accept", type: "header" as const, value })),
  ],
};

/** One pattern of addresses: the page's, its Markdown's, the file that answers both and the address search engines keep. */
type Address = { canonical: string; file: string; markdown: string; page: string };

/** Each way a page's address starts: with no language, with the default one written out, with another. */
function getPrefixes(locales: readonly string[] | undefined) {
  const [first, ...others] = locales ?? [];

  if (!first) {
    return [{ canonical: "", folder: "", page: "" }];
  }

  return [
    { canonical: "", folder: `/${first}`, page: "" },
    { canonical: "", folder: `/${first}`, page: `/${first}` },
    { canonical: "/:lang", folder: "/:lang", page: `/:lang(${others.join("|")})` },
  ];
}

function getHomeAddresses({ locales }: MarkdownSite): Address[] {
  return getPrefixes(locales).map(({ canonical, folder, page }) => ({
    canonical: canonical || "/",
    file: `/${MARKDOWN_FOLDER}${folder}/index.md`,
    markdown: page ? `${page}.md` : "/index.md",
    page: page || "/",
  }));
}

/** Pages under one folder, in one pattern: `/pricing/:page(brl|eur)`. */
function getPageAddresses({
  pages,
  site,
}: {
  pages: readonly MarkdownPage[];
  site: MarkdownSite;
}): Address[] {
  const [first] = pages;

  if (!first) {
    return [];
  }

  const { file, oneLanguage, variantOf } = first;
  // A file we wrote is one page's, and its own address names no page.
  const kept = variantOf ?? (file ? first.path : "/:page");
  const isHome = kept === "/";
  const pattern = `/:page(${pages.map(({ path }) => path.slice(1)).join("|")})`;

  return getPrefixes(site.locales).map(({ canonical, folder, page }) => {
    const language = oneLanguage ? "" : canonical;
    const written = `/${MARKDOWN_FOLDER}${oneLanguage ? getPrefixes(site.locales)[0]?.folder : folder}/:page.md`;

    return {
      canonical: isHome ? language || "/" : `${language}${kept}`,
      file: file ?? written,
      markdown: `${page}${pattern}.md`,
      page: `${page}${pattern}`,
    };
  });
}

/** Pages one pattern can serve: written by the build in the same way, with the same canonical address. */
function groupPages(site: MarkdownSite): MarkdownPage[][] {
  const pages = getPages(site).filter(({ path }) => path !== "/");

  const groups = Map.groupBy(pages, ({ file, oneLanguage, variantOf }) =>
    JSON.stringify([file, oneLanguage, variantOf]),
  );

  return [...groups.values()];
}

function getAddresses(site: MarkdownSite): Address[] {
  return [
    ...getHomeAddresses(site),
    ...groupPages(site).flatMap((pages) => getPageAddresses({ pages, site })),
  ];
}

/**
 * Both answers depend on `Accept`, so a cache between us and a reader keeps them apart. `next start`
 * writes its own `Vary` over this one on a page's HTML, which every cache checks with us anyway
 * (`max-age=0, must-revalidate`).
 */
const VARY = { key: "Vary", value: "Accept" };

/** For `headers` in `next.config.ts`. */
export function getMarkdownHeaders(site: MarkdownSite): Headers {
  return getAddresses(site).flatMap(({ canonical, file, markdown, page }) => {
    const link = { key: "Link", value: `<${site.url}${canonical}>; rel="canonical"` };
    const type = { key: "Content-Type", value: `${MARKDOWN_TYPE}; charset=utf-8` };
    const isWrittenByUs = !file.startsWith(`/${MARKDOWN_FOLDER}/`);

    return [
      { headers: [VARY], source: page },
      { ...ASKS_FOR_MARKDOWN, headers: [link, type], source: page },
      { headers: [VARY, link, type], source: markdown },
      ...(isWrittenByUs ? [{ headers: [VARY, link, type], source: file }] : []),
    ];
  });
}

/**
 * For `rewrites().beforeFiles` in `next.config.ts`. A site with languages names the one of an address
 * without any before these are read.
 */
export function getMarkdownRewrites(site: MarkdownSite): BeforeFiles {
  return [
    { destination: `/${MARKDOWN_FOLDER}/llms.txt`, source: "/llms.txt" },
    ...getAddresses(site).flatMap(({ file, markdown, page }) => [
      { ...ASKS_FOR_MARKDOWN, destination: file, source: page },
      { destination: file, source: markdown },
    ]),
  ];
}
