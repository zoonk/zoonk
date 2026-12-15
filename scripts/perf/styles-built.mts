import { existsSync, globSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { gzipSync } from "node:zlib";
import { z } from "zod";
import { budgetProblems } from "./styles.mts";

const metaSchema = z.object({ headers: z.object({ link: z.string().optional() }).optional() });

export function headAssets({ html, linkHeader = "" }: { html: string; linkHeader?: string }) {
  const head = html.split("</head>", 1)[0] ?? "";
  const fonts = new Set<string>();
  const styles = new Set<string>();

  function collect(href: string | undefined, attributes: string) {
    if (!href || /\bmedia="print"/u.test(attributes)) {
      return;
    }

    const preload = /\brel="?preload\b/u.test(attributes);

    if (/\brel="stylesheet"/u.test(attributes) || (preload && /\bas="?style\b/u.test(attributes))) {
      styles.add(href);
    }

    if (preload && /\bas="?font\b/u.test(attributes)) {
      fonts.add(href);
    }
  }

  for (const [tag] of head.matchAll(/<link\b[^>]*>/gu)) {
    collect(/\bhref="(?<href>[^"]+)"/u.exec(tag)?.groups?.href, tag);
  }

  for (const match of linkHeader.matchAll(/<(?<href>[^>]+)>;(?<attrs>[^,]+)/gu)) {
    collect(match.groups?.href, match.groups?.attrs ?? "");
  }

  const inline = [...head.matchAll(/<style\b[^>]*>(?<css>[\s\S]*?)<\/style>/gu)]
    .map((match) => match.groups?.css)
    .join("");

  return { fonts: [...fonts], inline, styles: [...styles] };
}

function readLinkHeader(file: string) {
  if (existsSync(file)) {
    return metaSchema.parse(JSON.parse(readFileSync(file, "utf8"))).headers?.link;
  }
}

export function builtDocumentProblems({ app, dist }: { app: string; dist: string }) {
  const root = join(dist, "server/app");
  const documents = globSync("**/*.html", { cwd: root });
  const sizes = new Map<string, number>();

  function assetSize(href: string): number {
    const path = join(dist, href.replace(/^\/_next\//u, "").split("?")[0] ?? "");
    const cached = sizes.get(path);

    if (cached !== undefined) {
      return cached;
    }

    const data = readFileSync(path);
    const size = path.endsWith(".css") ? gzipSync(data).length : data.length;
    sizes.set(path, size);
    return size;
  }

  function inspect(where: string) {
    const path = join(root, where);
    const html = readFileSync(path, "utf8");

    if (!html) {
      return [];
    }

    const linkHeader = readLinkHeader(path.replace(/\.html$/u, ".meta"));
    const { styles, fonts, inline } = headAssets({ html, linkHeader });

    if (styles.length === 0 && !inline && !where.startsWith("_")) {
      return [`${where} has no stylesheet. Import the app stylesheet in its layout.`];
    }

    return budgetProblems({
      app,
      css: styles.reduce(
        (sum, href) => sum + assetSize(href),
        inline ? gzipSync(inline).length : 0,
      ),
      fonts: fonts.map((href) => assetSize(href)),
      html,
      sheets: styles.map((href) => `${basename(href)} ${assetSize(href)}`).join(" + "),
      where,
    });
  }

  if (documents.length === 0) {
    throw new Error(`No prerendered documents found in ${root}`);
  }

  return documents.flatMap((name) => inspect(name));
}
