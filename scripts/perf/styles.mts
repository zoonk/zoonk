import { dirname, join, sep } from "node:path";
import { AtRule, type ChildNode, type Declaration, type Node, Rule, parse } from "postcss";

// Staff and development apps, which scan whole packages.
const LARGE_APP_CSS_BYTES = 75_000;
// Main's app pages block on the base and the app's utilities as two files, which costs about
// 2,300 bytes over one sheet: 73,435 on the heaviest (Subscription) when this was set, with the
// room the single sheet had. The base keeps its address across releases, so a learner coming back
// after one downloads only the utilities, about 7,000 bytes fewer than the whole sheet was.
const MAIN_APP_CSS_BYTES = 77_500;
// A public page blocks on Main's base and on `public-site.css`, whose utilities come only from
// what public pages can draw: 55,249 bytes on the heaviest (Explore courses) when this was set,
// against 83,763 with the app's whole sheet. It grows with the code public pages import and no
// longer with every screen of the app, so 8% of room is for the site's own growth.
const PUBLIC_PAGE_CSS_BYTES = 60_000;
// A company's page, its jobs and its requests block on the sites' base and on `site.css`, whose
// utilities come only from what those pages can draw: 36,611 bytes when this was set. A page's
// interactive piece is always a formula model; importing the whole activity registry for it costs
// about 9,000 bytes more than this.
const COMPANY_PAGE_CSS_BYTES = 40_000;
// The blog and the sign-in pages scan only the kit files they import (20,804 and 16,926 bytes when
// this was set). Scanning the whole kit again costs either one more than this.
const DEFAULT_CSS_BYTES = 30_000;
const FONT_BYTES = 32_000;
const RULE_PREVIEW = 60;
const SHOWN_PROBLEMS = 10;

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
    where.replaceAll(sep, "/").endsWith("/plan-link/[planId].html") ||
    where.endsWith(`${sep}public-site.css`);

  if (app === "main" || app === "schools") {
    return publicPage ? PUBLIC_PAGE_CSS_BYTES : MAIN_APP_CSS_BYTES;
  }

  // A company site's learner screens are Main's, so they get Main's room; the company's own page doesn't.
  if (app === "sites") {
    return where.endsWith(`${sep}site.css`) ? COMPANY_PAGE_CSS_BYTES : MAIN_APP_CSS_BYTES;
  }

  return ["admin", "mailbox", "playground"].includes(app) ? LARGE_APP_CSS_BYTES : DEFAULT_CSS_BYTES;
}

export function budgetProblems({
  app,
  where,
  css,
  fonts,
  html,
  sheets = "",
}: {
  app: string;
  where: string;
  css: number;
  fonts: number[];
  html?: string;
  /** Each sheet's share, so the message shows which one grew. */
  sheets?: string;
}) {
  const problems = [];
  const limit = cssLimit({ app, html, where });

  if (css > limit) {
    problems.push(
      `${where} blocks on ${css} bytes of gzipped CSS (maximum ${limit})${sheets && `: ${sheets}`}. Check Tailwind sources and root imports; \`pnpm perf:styles\` prints each sheet's size.`,
    );
  }

  if (fonts.length > 1 || (fonts[0] ?? 0) > FONT_BYTES) {
    problems.push(
      `${where} preloads ${fonts.length} fonts (${fonts.join(", ")} bytes). Only preload the Latin text face in @zoonk/ui/fonts.`,
    );
  }

  return problems;
}

const FULL_LAYER = "utilities";
const SCOPED_LAYER = "site";

type LayerDeclaration = { important: boolean; text: string; utility: string };

function isLayer(node: ChildNode, name: string): node is AtRule {
  return node.type === "atrule" && node.name === "layer" && node.params === name;
}

/** The selectors and conditions around a declaration, outermost first, up to its layer. */
function pathTo(declaration: Declaration, top: AtRule) {
  const path: string[] = [];
  let node: Node | undefined = declaration.parent;

  while (node && node !== top) {
    if (node instanceof Rule) {
      path.unshift(node.selector);
    } else if (node instanceof AtRule) {
      path.unshift(`@${node.name} ${node.params}`);
    }

    node = node.parent;
  }

  return path.map((part) => part.replaceAll(/\s+/gu, " "));
}

/** Every declaration a layer makes, in order. */
function layerDeclarations({ css, layer }: { css: string; layer: string }) {
  const found: LayerDeclaration[] = [];

  parse(css).each((top) => {
    if (isLayer(top, layer)) {
      top.walkDecls((declaration) => {
        const path = pathTo(declaration, top);
        const value = declaration.value.replaceAll(/\s+/gu, " ");
        const force = declaration.important === true ? " !important" : "";

        found.push({
          important: declaration.important === true,
          text: `${path.join(" > ")} { ${declaration.prop}: ${value}${force} }`,
          utility: path[0] ?? "",
        });
      });
    }
  });

  return found;
}

/** `!name` in a script reads as a class to Tailwind in some places; no element carries one. */
function isClass({ utility }: LayerDeclaration) {
  return !utility.startsWith(String.raw`.\!`);
}

/** The declarations of `some` that `all` doesn't make, or makes in another order. */
function outOfOrder({ all, some }: { all: LayerDeclaration[]; some: LayerDeclaration[] }) {
  const texts = all.map(({ text }) => text);
  const missing: LayerDeclaration[] = [];
  let next = 0;

  for (const declaration of some) {
    const at = texts.indexOf(declaration.text, next);
    next = at === -1 ? next : at + 1;

    if (at === -1) {
      missing.push(declaration);
    }
  }

  return missing;
}

/**
 * What lets one page hold both a scoped sheet and the app's whole utilities, in either order.
 * The app's utilities sit in a later layer, so they decide every style the scoped sheet also
 * sets; that is only the same result when the scoped rules are some of the app's, in its order.
 */
export function scopedSheetProblems({
  full,
  fullName,
  scoped,
  scopedName,
}: {
  /** The compiled, unminified sheets. */
  full: string;
  fullName: string;
  scoped: string;
  scopedName: string;
}) {
  const problems: string[] = [];

  parse(full).each((node) => {
    const layered =
      node.type === "atrule" && ["layer", "property", "keyframes"].includes(node.name);

    if (!layered && node.type !== "comment") {
      const name = node.type === "rule" ? node.selector : node.toString().slice(0, RULE_PREVIEW);

      problems.push(
        `${fullName} draws "${name}" outside a layer. It loads after a public page's own styles, where a plain rule would beat them: move the rule to base.css.`,
      );
    }
  });

  const all = layerDeclarations({ css: full, layer: FULL_LAYER });
  const some = layerDeclarations({ css: scoped, layer: SCOPED_LAYER });

  for (const { text } of outOfOrder({ all, some: some.filter((item) => isClass(item)) })) {
    problems.push(
      `${scopedName} generates "${text}", which ${fullName} doesn't, or generates later. Both take their theme from one theme.css, so one's rules are some of the other's in the same order.`,
    );
  }

  const forced = new Set(some.filter(({ important }) => important).map(({ text }) => text));

  for (const { text } of all.filter((item) => item.important && isClass(item))) {
    if (!forced.has(text)) {
      problems.push(
        `${scopedName} lacks the important "${text}" that ${fullName} has. A layer's important declarations beat a later layer's, so it needs them all: \`findImportantClasses\` in packages/ui/src/sheet-sources.ts has to find this one.`,
      );
    }
  }

  return problems.slice(0, SHOWN_PROBLEMS);
}
