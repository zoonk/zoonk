import { readFile, readdir, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { z } from "zod";
import {
  BLOCKING_CSS_BUDGET,
  PRELOADED_FONTS_BUDGET,
  ROOT,
  UNBUDGETED_APPS,
  gzipBytes,
  kilobytes,
  sheetClasses,
} from "./styles.mts";

const LISTED_CLASSES = 5;

const metaSchema = z.object({ headers: z.object({ link: z.string().optional() }).optional() });

function attribute(link: string, name: string) {
  return new RegExp(`\\b${name}="(?<value>[^"]*)"`, "u").exec(link)?.groups?.value;
}

/** What the head links: its blocking and preloaded stylesheets and its preloaded fonts. */
export function headAssets({ html, linkHeader }: { html: string; linkHeader?: string }) {
  const head = html.slice(0, html.indexOf("</head>"));
  const links = [...head.matchAll(/<link\b[^>]*>/gu)].map((match) => match[0]);

  const stylesheets = links
    .filter((link) => {
      const rel = attribute(link, "rel");
      const media = attribute(link, "media");

      return (
        (rel === "stylesheet" || (rel === "preload" && attribute(link, "as") === "style")) &&
        media !== "print"
      );
    })
    .map((link) => attribute(link, "href") ?? "");

  const headerFonts = [...(linkHeader ?? "").matchAll(/<(?<href>[^>]+)>;[^,]*as="font"/gu)].map(
    (match) => match.groups?.href ?? "",
  );

  const htmlFonts = links
    .filter((link) => attribute(link, "rel") === "preload" && attribute(link, "as") === "font")
    .map((link) => attribute(link, "href") ?? "");

  const pageSheet = links.find((link) => link.includes('data-page-styles="page"'));
  const fullSheet = /l\.href="(?<href>[^"]+)"/u.exec(head)?.groups?.href;

  return {
    fonts: [...new Set([...headerFonts, ...htmlFonts])],
    fullSheet,
    pageSheet: pageSheet ? attribute(pageSheet, "href") : undefined,
    stylesheets: [...new Set(stylesheets)],
  };
}

/** The class names a document draws with. */
export function documentClasses(html: string) {
  return new Set(
    [...html.matchAll(/\bclass="(?<names>[^"]*)"/gu)].flatMap((match) =>
      (match.groups?.names ?? "").split(/\s+/u),
    ),
  );
}

/** The documents a build serves: Next also writes an empty file for each shell it never serves. */
async function listDocuments(dir: string): Promise<string[]> {
  const files = await readdir(dir, { recursive: true });
  const documents = files.filter((file) => file.endsWith(".html")).map((file) => join(dir, file));

  const sizes = await Promise.all(
    documents.map(async (file) => {
      const info = await stat(file);
      return info.size;
    }),
  );

  return documents.filter((_file, index) => (sizes[index] ?? 0) > 0);
}

async function readMeta(file: string) {
  try {
    return metaSchema.parse(JSON.parse(await readFile(file, "utf8")));
  } catch {
    return {};
  }
}

/**
 * What each prerendered document of a build blocks on and preloads: its stylesheets under the
 * budget, at most one font, and with its own sheet, every class its shell draws in that sheet. In
 * an app whose pages have their own sheets, every document links one.
 */
export async function builtDocumentProblems({
  app,
  dist,
  pageStyles,
}: {
  app: string;
  dist: string;
  pageStyles: boolean;
}) {
  const root = resolve(ROOT, dist);
  const documents = await listDocuments(join(root, "server", "app"));
  const files = new Map<string, Promise<string>>();

  const read = (href: string) => {
    const path = join(root, href.replace(/^\/_next\//u, ""));
    const text = files.get(path) ?? readFile(path, "utf8");
    files.set(path, text);
    return text;
  };

  const media = await readdir(join(root, "static", "media")).catch(() => []);
  const fullAsset = media.find((file) => /^globals\.[^/]+\.css$/u.test(file));

  const fullClasses = fullAsset
    ? sheetClasses(await read(`/_next/static/media/${fullAsset}`))
    : new Set();

  const problems = await Promise.all(
    documents.map(async (document) => {
      const html = await readFile(document, "utf8");
      const meta = await readMeta(document.replace(/\.html$/u, ".meta"));
      const assets = headAssets({ html, linkHeader: meta.headers?.link });
      const where = document.slice(join(root, "server", "app").length + 1);
      const found: string[] = [];

      // The error document loads its styles with its content, since every page ships it, and Next's
      // own documents draw with inline styles, so only a document drawing the app's classes counts.
      const drawsAppClasses = [...documentClasses(html)].some((name) => fullClasses.has(name));

      if (
        pageStyles &&
        drawsAppClasses &&
        !html.includes("data-page-styles=") &&
        !where.startsWith("_global-error")
      ) {
        found.push(
          `${where} links none of the app's sheets, so it draws unstyled: check that the build wrote .page-styles/manifest.js and that the root layout renders <PageStylesRoot>.`,
        );
      }

      const sheets = await Promise.all(assets.stylesheets.map((href) => read(href)));
      const blocking = sheets.reduce((total, css) => total + gzipBytes(css), 0);

      if (blocking > BLOCKING_CSS_BUDGET && !UNBUDGETED_APPS.has(app)) {
        found.push(
          `${where} blocks on ${kilobytes(blocking)} of CSS, over ${kilobytes(BLOCKING_CSS_BUDGET)}: render its <PageStyles> outside any Suspense, and keep stylesheet imports out of boundaries every page ships, such as global-error.`,
        );
      }

      const fontBytes = await Promise.all(
        assets.fonts.map(async (href) => {
          const font = await readFile(join(root, href.replace(/^\/_next\//u, "")));
          return font.length;
        }),
      );

      const fontTotal = fontBytes.reduce((total, bytes) => total + bytes, 0);

      if (
        assets.fonts.length > PRELOADED_FONTS_BUDGET.files ||
        fontTotal > PRELOADED_FONTS_BUDGET.bytes
      ) {
        found.push(
          `${where} preloads ${assets.fonts.length} fonts (${kilobytes(fontTotal)}): preload only Geist's Latin subset (packages/ui/src/fonts.ts).`,
        );
      }

      if (assets.pageSheet && assets.fullSheet) {
        const own = sheetClasses(await read(assets.pageSheet));
        const every = sheetClasses(await read(assets.fullSheet));

        const missing = [...documentClasses(html)].filter(
          (name) => every.has(name) && !own.has(name),
        );

        if (missing.length > 0) {
          found.push(
            `${where} draws ${missing.slice(0, LISTED_CLASSES).join(", ")} without its own sheet's rules: the file using them isn't in the page's imports, or its import() is wrapped in withFullStyles.`,
          );
        }
      }

      return found;
    }),
  );

  const missingFull =
    pageStyles && !fullAsset
      ? [
          `${dist} has no full sheet in static/media: check that the build wrote .page-styles/manifest.js.`,
        ]
      : [];

  return [...missingFull, ...problems.flat()];
}
