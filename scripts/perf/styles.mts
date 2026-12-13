import { dirname, join, sep } from "node:path";

const LARGE_APP_CSS_BYTES = 75_000;
// Public course pages load the site frame, catalog and questions on top of Main's shared styles:
// 83,553 bytes when this was set, with room for a few rules before the next look.
const PUBLIC_PAGE_CSS_BYTES = 85_000;
const DEFAULT_CSS_BYTES = 40_000;
const FONT_BYTES = 32_000;

export function sourceProblems({
  entry,
  text,
  where,
}: {
  entry: boolean;
  text: string;
  where: string;
}) {
  const problems = [];
  const workspace = where.split(sep).slice(0, 2).join(sep);

  const sources = [...text.matchAll(/@source\s+["'](?<path>[^"']+)["']/gu)].map((match) =>
    join(dirname(where), match.groups?.path ?? ""),
  );

  if (entry && !sources.some((source) => source.startsWith(workspace + sep))) {
    problems.push(`${where} needs @source for its own files.`);
  }

  for (const source of sources) {
    const [folder, name] = source.split(sep);

    if (
      !source.startsWith(workspace + sep) &&
      !(folder === "packages" && name && /^[\w-]+$/u.test(name))
    ) {
      problems.push(
        `${where} scans ${source}. Limit @source to this workspace and the packages it renders.`,
      );
    }
  }

  return problems;
}

function cssLimit({ app, html, where }: { app: string; html?: string; where: string }) {
  // The global 404 and shared plan stream the public frame after their static shell.
  const publicPage =
    html?.includes('data-slot="public-page"') ||
    where === "_not-found.html" ||
    where.replaceAll(sep, "/").endsWith("/plan-link/[planId].html");

  if (app === "main" && publicPage) {
    return PUBLIC_PAGE_CSS_BYTES;
  }

  return ["main", "admin", "playground"].includes(app) ? LARGE_APP_CSS_BYTES : DEFAULT_CSS_BYTES;
}

export function budgetProblems({
  app,
  where,
  css,
  fonts,
  html,
}: {
  app: string;
  where: string;
  css: number;
  fonts: number[];
  html?: string;
}) {
  const problems = [];
  const limit = cssLimit({ app, html, where });

  if (css > limit) {
    problems.push(
      `${where} blocks on ${css} bytes of gzipped CSS (maximum ${limit}). Check Tailwind sources and root imports.`,
    );
  }

  if (fonts.length > 1 || (fonts[0] ?? 0) > FONT_BYTES) {
    problems.push(
      `${where} preloads ${fonts.length} fonts (${fonts.join(", ")} bytes). Only preload the Latin text face in @zoonk/ui/fonts.`,
    );
  }

  return problems;
}
