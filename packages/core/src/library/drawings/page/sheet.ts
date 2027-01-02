import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { safeAsync } from "@zoonk/utils/error";
import { escapeHtml } from "@zoonk/utils/escape-html";
import { logWarning } from "@zoonk/utils/logger";
import { type Page, type Route } from "playwright-core";
import { stylesFor } from "./stylesheet";

/** The room a lesson gives its drawing on a phone. */
export const PANEL = { height: 230, width: 329 } as const;

/**
 * Every app sits two folders below the root. `DRAWING_FILES` brings the fonts: traced from here, all
 * of core's source would ship with the API.
 */
const CORE_DIR = join(/* turbopackIgnore: true */ process.cwd(), "../../packages/core/src");

/** No such site exists: the page asks it for what `serve` has, and gets nothing from anywhere else. */
const ORIGIN = "https://drawing.invalid";
const EDGE = 12;
const VIEW_HEIGHT = 900;
const VIEW_MARGIN = 16;

/** Geist first, as in the app, then a font for what it doesn't draw: a server has none of its own. */
const FONTS = [
  { family: "Geist", file: "images/fonts/Geist-Variable.ttf", weight: "100 900" },
  {
    family: "Geist Mono",
    file: "library/drawings/page/fonts/geist-mono-latin.woff2",
    weight: "100 900",
  },
  { family: "Noto Sans", file: "images/fonts/NotoSans-650.ttf", weight: "100 900" },
  { family: "Noto Sans CJK", file: "images/fonts/NotoSansCJK-650.otf", weight: "100 900" },
  { family: "Noto Sans Math", file: "images/fonts/NotoSansMath-Regular.ttf", weight: "100 900" },
  {
    family: "Noto Sans Symbols 2",
    file: "images/fonts/NotoSansSymbols2-Regular.ttf",
    weight: "100 900",
  },
] as const;

/** A line a program gives no fill is only a line: SVG would fill the shape it makes with black, in either scheme. */
const LINE_STYLES = `:where(path, polyline)[class*="stroke-"]:not([class*="fill-"]) { fill: none; }`;

const FONT_STYLES = `${FONTS.map(
  ({ family, weight }, index) =>
    `@font-face { font-family: "${family}"; font-weight: ${weight}; src: url("${ORIGIN}/font/${String(index)}"); }`,
).join("\n")}
body { font-family: Geist, "Noto Sans", "Noto Sans CJK", "Noto Sans Math", "Noto Sans Symbols 2"; margin: 0; }
#sheet { align-items: start; display: grid; gap: 12px; padding: 12px; }
figure { box-sizing: border-box; margin: 0; padding: ${String(EDGE)}px; }
figcaption { padding-top: 16px; }`;

/** One picture on a sheet, and what it's called. */
export type Shown = { label?: string; markup: string };

export type Layout = { columns: number; scale?: number; scheme?: "dark" | "light"; width?: number };

/** The bytes of a picture by its name, or null when there's none. */
export type LoadPicture = (name: string) => Promise<Buffer | null>;

async function answer(route: Route, pathname: string, loadPicture: LoadPicture): Promise<void> {
  const [, kind = "", name = ""] = pathname.split("/").map((part) => decodeURIComponent(part));
  const font = kind === "font" ? FONTS[Number(name)] : undefined;
  const body = font ? await readFile(join(CORE_DIR, font.file)) : await loadPicture(name);

  await (body
    ? route.fulfill({ body, headers: { "access-control-allow-origin": "*" } })
    : route.fulfill({ status: 404 }));
}

/** Answers everything a page asks for: only our own fonts and pictures ever load. */
export async function serve(route: Route, loadPicture: LoadPicture): Promise<void> {
  const { origin, pathname } = new URL(route.request().url());

  if (origin !== ORIGIN) {
    await route.abort();
    return;
  }

  const { error } = await safeAsync(() => answer(route, pathname, loadPicture));

  if (error) {
    logWarning("A drawing's page didn't get a file", { error, pathname });
    // The page can be gone by now, and then there's nothing left to answer.
    await safeAsync(() => route.abort());
  }
}

/** The app's pictures get their address here, so a program can't name one of its own. */
function withPictures(markup: string): string {
  return markup.replaceAll(
    /<(?<tag>img|image)(?<rest>[^>]*) data-icon="(?<name>[^"]*)"/gu,
    (_, tag: string, rest: string, name: string) =>
      `<${tag}${rest} ${tag === "img" ? "src" : "href"}="${ORIGIN}/picture/${encodeURIComponent(name.replaceAll("&amp;", "&"))}" data-icon="${name}"`,
  );
}

/** A mark that ends some words stays beside the last of them, never alone on the next line. */
function withMarksKept(markup: string): string {
  return markup.replaceAll(/(?<=[^\s>])\s+(?=[✓✔✗✘✕✖×]\s*<)/gu, "\u00A0");
}

function sheetOf(items: readonly Shown[], { columns, width = PANEL.width }: Layout): string {
  const figures = items.map(
    ({ label, markup }, index) =>
      `<figure><div data-picture="${String(index)}" style="width:${String(width)}px">${withPictures(withMarksKept(markup))}</div>${label ? `<figcaption class="text-muted-foreground text-xs">${escapeHtml(label)}</figcaption>` : ""}</figure>`,
  );

  return `<div id="sheet" style="grid-template-columns:repeat(${String(columns)},${String(width + EDGE * 2)}px)">${figures.join("")}</div>`;
}

/**
 * Runs in the page: waits for its fonts and pictures, and squeezes the words this font draws wider
 * than they were measured, as an app does.
 */
async function settle(): Promise<void> {
  const pictures = [
    ...document.querySelectorAll<
      HTMLImageElement | (SVGElement & Pick<HTMLImageElement, "decode">)
    >("[data-icon]"),
  ];

  await Promise.all([
    document.fonts.ready,
    ...pictures.map((picture) =>
      picture.decode().then(
        () => null,
        () => {
          picture.dataset.missing = "";
        },
      ),
    ),
  ]);

  for (const words of document.querySelectorAll<SVGTextElement>("text[data-width]")) {
    const width = Number(words.dataset.width);

    if (words.getComputedTextLength() > width + 1) {
      words.setAttribute("textLength", String(width));
    }
  }
}

/** Puts pictures side by side on a page, in the app's styles. */
export async function layOut({
  items,
  layout,
  page,
}: {
  items: readonly Shown[];
  layout: Layout;
  page: Page;
}): Promise<void> {
  const { columns, scheme = "light", width = PANEL.width } = layout;
  const styles = await stylesFor(items.map(({ markup }) => markup));

  await page.setViewportSize({
    height: VIEW_HEIGHT,
    width: columns * (width + EDGE * 3) + VIEW_MARGIN,
  });

  // A class can hold any text, and `</style>` in one would end the styles early.
  const safeStyles = styles.replaceAll("</", String.raw`<\/`);

  await page.setContent(
    `<!doctype html><html class="${scheme}" style="color-scheme:${scheme}"><head><style>${safeStyles}</style><style>${LINE_STYLES}\n${FONT_STYLES}</style></head><body class="bg-background text-foreground">${sheetOf(items, layout)}</body></html>`,
    { waitUntil: "load" },
  );

  await page.evaluate(settle);
}
