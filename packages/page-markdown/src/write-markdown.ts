import { globSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { type Element } from "hast";
import { getLlmsTxt } from "./llms-txt";
import { type PublicPage, getPageMarkdown, readPublicPage } from "./page-markdown";
import {
  MARKDOWN_FOLDER,
  type MarkdownPage,
  type MarkdownSite,
  getMarkdownUrl,
  getPagePath,
  getPages,
} from "./site";

type Build = { app: string; dist: string; htmlFiles: Map<string, string>; site: MarkdownSite };

type ReadPage = PublicPage & {
  content: Element;
  description: string;
  locale: string | undefined;
  markdownUrl: string;
  page: MarkdownPage;
  pageUrl: string;
  title: string;
};

/** The HTML the build wrote for each page, by its route. For Vercel, Next.js keeps it in a folder of its route's own. */
function findHtmlFiles(app: string, dist: string): Map<string, string> {
  const server = join(app, dist, "server");
  const files = globSync(["app/**/*.html", "route-cache/APP_PAGE/*/$/**/*.html"], { cwd: server });

  return new Map(
    files.map((file) => [
      file.replace(/^(?:app|route-cache\/APP_PAGE\/[^/]+\/\$)/u, "").replace(/\.html$/u, ""),
      join(server, file),
    ]),
  );
}

function getHtmlFile({ htmlFiles }: Build, route: string): string | undefined {
  return htmlFiles.get(route === "/" ? "/index" : route);
}

/** A page as the build wrote it, with everything its Markdown needs, or an error that says what's missing. */
async function readPage({
  build,
  locale,
  page,
}: {
  build: Build;
  locale: string | undefined;
  page: MarkdownPage;
}): Promise<ReadPage> {
  const { site } = build;
  const route = getPagePath({ locale, path: page.path });
  const file = getHtmlFile(build, route);

  if (!file) {
    throw new Error(
      `${route} has no static HTML to turn into Markdown. Prerender it, or take it out of the app's markdown-site.ts.`,
    );
  }

  const read = readPublicPage(await readFile(file, "utf8"));
  const { content, description, title } = read;

  if (!content || !description || !title) {
    throw new Error(
      `${route} needs a <main>, a title and a description: its Markdown and llms.txt are made of them.`,
    );
  }

  const address = getPagePath({
    locale: locale === site.locales?.[0] ? undefined : locale,
    path: page.variantOf ?? page.path,
  });

  const pageUrl = `${site.url}${address}`;
  const markdownUrl = page.file ? `${site.url}${page.file}` : getMarkdownUrl(pageUrl);

  if (!read.markdownUrl || new URL(read.markdownUrl, site.url).toString() !== markdownUrl) {
    throw new Error(
      `${route} names ${read.markdownUrl ?? "no address"} as its Markdown, which is at ${markdownUrl}. Put getMarkdownAlternate(url) from @zoonk/page-markdown/site in its metadata's alternates.types.`,
    );
  }

  return { ...read, content, description, locale, markdownUrl, page, pageUrl, title };
}

/** What the page is, where it is and its language, which its text doesn't say. */
async function getTop({ description, language, page, pageUrl, title }: ReadPage): Promise<string> {
  const facts = [
    ["title", title],
    ["description", description],
    ["url", pageUrl],
    ["language", language ?? "en"],
    ...Object.entries((await page.facts?.(pageUrl)) ?? {}),
  ];

  const lines = facts.map(([name, value]) => `${name}: ${JSON.stringify(value)}`);
  return ["---", ...lines, "---"].join("\n");
}

async function writePage({ app, site }: Build, read: ReadPage): Promise<void> {
  const { locale, page, pageUrl } = read;
  const words = getPageMarkdown({ ...read, site });

  if (!words.startsWith("# ")) {
    throw new Error(
      `${pageUrl} needs its <h1> before any other text, so its Markdown starts with it.`,
    );
  }

  const name = page.path === "/" ? "index" : page.path;
  const to = join(getMarkdownFolder(app), locale ?? "", `${name}.md`);
  const top = await getTop(read);
  await mkdir(dirname(to), { recursive: true });
  await writeFile(to, `${top}\n\n${words}\n[llms.txt](${site.url}/llms.txt)\n`);
}

function isUnder(path: string, folder: string): boolean {
  return path === folder || path.startsWith(`${folder}/`);
}

/** The static pages of the default language, by their address in it, with the HTML of each. */
async function listStaticPages(build: Build): Promise<{ file: string; path: string }[]> {
  const { app, dist, site } = build;
  const locale = site.locales?.[0];
  const manifest = await readFile(join(app, dist, "prerender-manifest.json"), "utf8");
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Next.js's own file; a new shape lists no home page and stops here.
  const { routes } = JSON.parse(manifest) as { routes: Record<string, { compute?: string }> };

  const pages = Object.entries(routes)
    .filter(([route, { compute }]) => compute === "static" && !route.startsWith("/_"))
    .filter(([route]) => !locale || isUnder(route, `/${locale}`))
    .map(([route]) => (locale ? route.slice(locale.length + 1) || "/" : route))
    .flatMap((path) => {
      const file = getHtmlFile(build, getPagePath({ locale, path }));
      return file ? [{ file, path }] : [];
    });

  if (!pages.some(({ path }) => path === "/")) {
    throw new Error(
      `${dist}/prerender-manifest.json doesn't list the home page as static, so Next.js writes it another way now. Update listStaticPages.`,
    );
  }

  return pages;
}

/** A page people can find and an agent can't: someone added it and no list has it. */
async function checkEveryPageIsListed(build: Build): Promise<void> {
  const { site } = build;
  const known = new Set(getPages(site).map(({ path }) => path));

  const isKnown = (path: string) =>
    known.has(path) || site.without.some((folder) => isUnder(path, folder));

  const pages = await listStaticPages(build);

  const unknown = await Promise.all(
    pages
      .filter(({ path }) => !isKnown(path))
      .map(async ({ file, path }) => {
        const { isIndexed } = readPublicPage(await readFile(file, "utf8"));
        return isIndexed ? [path] : [];
      }),
  );

  const missing = unknown.flat();

  if (missing.length > 0) {
    throw new Error(
      `AI agents can't read ${missing.join(", ")}. Add each to a group in the app's markdown-site.ts, or to \`without\` if it isn't a page about the product.`,
    );
  }
}

function isWrittenIn({ locales }: MarkdownPage, locale: string | undefined): boolean {
  return !locales || (locale !== undefined && locales.includes(locale));
}

/**
 * Runs right after `next build`, and writes each public page's Markdown from the HTML that build
 * wrote, with `llms.txt`. They're static files under `public`, so answering an agent runs nothing
 * and a deployment can't serve another one's words. Vercel uploads files the build command adds
 * there, but not a changed copy of one that was there before, so all of it goes in a folder of its own.
 */
export async function writeMarkdown({
  app,
  locale,
  site,
}: {
  app: string;
  locale: string | undefined;
  site: MarkdownSite;
}): Promise<void> {
  const dist = process.env.E2E_TESTING === "true" ? ".next-e2e" : ".next";
  const build = { app, dist, htmlFiles: findHtmlFiles(app, dist), site };
  const isFirst = locale === site.locales?.[0];

  const pages = await Promise.all(
    getPages(site)
      .filter((page) => (page.oneLanguage ? isFirst : isWrittenIn(page, locale)))
      .map((page) => readPage({ build, locale, page })),
  );

  await Promise.all(pages.filter(({ page }) => !page.file).map((page) => writePage(build, page)));

  if (isFirst) {
    await checkEveryPageIsListed(build);
    await writeLlmsTxt(build, pages);
  }
}

async function writeLlmsTxt({ app, site }: Build, pages: ReadPage[]): Promise<void> {
  const listed = pages.filter(({ page }) => !page.variantOf);

  const llmsTxt = getLlmsTxt({
    getListed: (group) =>
      listed
        .filter(({ page }) => group.pages.includes(page))
        .map((page) => ({ ...page, url: page.markdownUrl })),
    site,
    summary: listed.find(({ page }) => page.path === "/")?.description ?? "",
  });

  await writeFile(join(getMarkdownFolder(app), "llms.txt"), llmsTxt);
}

function getMarkdownFolder(app: string): string {
  return join(app, "public", MARKDOWN_FOLDER);
}

export async function emptyMarkdownFolder(app: string): Promise<void> {
  const folder = getMarkdownFolder(app);
  await rm(folder, { force: true, recursive: true });
  await mkdir(folder, { recursive: true });
}
