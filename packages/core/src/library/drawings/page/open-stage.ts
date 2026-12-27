import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { type Browser, type Page, type Route } from "playwright-core";
import { launchBrowser } from "./launch-browser";
import { loadPageScripts } from "./load-scripts";
import { type FlatPicture } from "./scripts/flat-picture";
import { type Finding } from "./scripts/measure";
import { type Point } from "./scripts/svg-path";
import { stylesFor } from "./stylesheet";

/** The room a lesson gives its drawing on a phone. */
export const PANEL = { height: 230, width: 329 } as const;

const CORE_DIR = join(process.cwd(), "../../packages/core/src");
const ORIGIN = "https://drawing.invalid";
const EDGE = 12;
const VIEW_HEIGHT = 900;
const MOST_PAGE_HEIGHT = 16_000;
const FLAT_COLUMNS = 6;

/** Geist first, as in the app, then a font for each script it doesn't draw. */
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
] as const;

const FONT_STYLES = `${FONTS.map(
  ({ family, weight }, index) =>
    `@font-face { font-family: "${family}"; font-weight: ${weight}; src: url("${ORIGIN}/font/${String(index)}"); }`,
).join("\n")}
body { font-family: Geist, "Noto Sans", "Noto Sans CJK", "Noto Sans Math"; margin: 0; }
#sheet { align-items: start; display: grid; gap: 12px; padding: 12px; }
figure { box-sizing: border-box; margin: 0; padding: ${String(EDGE)}px; }
figure > div { margin: -${String(EDGE)}px; padding: ${String(EDGE)}px; }
figcaption { padding-top: 16px; }
[data-ring] { border-radius: 10px; outline: 3px solid var(--viz-accent); outline-offset: 3px; }`;

/** One picture on a sheet, what it's called, and what gets a ring because it can be touched. */
export type Shown = { label?: string; markup: string; touched?: readonly string[] };

type Layout = { columns: number; scale?: number; scheme?: "dark" | "light"; width?: number };

/** The bytes of a picture by its name, or null when there's none. */
export type LoadPicture = (name: string) => Promise<Buffer | null>;

export type Stage = {
  /** Every picture as plain shapes, by day and by night. */
  flatten: (markups: readonly string[]) => Promise<{ day: FlatPicture; night: FlatPicture }[]>;
  /** What an art director would circle, for whoever fixes it. */
  hints: (markups: readonly string[]) => Promise<string[]>;
  measure: (markups: readonly string[]) => Promise<string[]>;
  middles: (markups: readonly string[], id: string) => Promise<(Point | null)[]>;
  /** The pictures side by side, as a PNG. */
  shoot: (items: readonly Shown[], layout: Layout) => Promise<Buffer>;
};

type PageCall = "flattenPage" | "hintsOfPage" | "measurePage" | "middlesOf";

async function serve(route: Route, loadPicture: LoadPicture): Promise<void> {
  const { origin, pathname } = new URL(route.request().url());
  const [, kind = "", name = ""] = pathname.split("/").map((part) => decodeURIComponent(part));

  if (origin !== ORIGIN) {
    await route.abort();
    return;
  }

  const font = kind === "font" ? FONTS[Number(name)] : undefined;
  const body = font ? await readFile(join(CORE_DIR, font.file)) : await loadPicture(name);

  await (body
    ? route.fulfill({ body, headers: { "access-control-allow-origin": "*" } })
    : route.fulfill({ status: 404 }));
}

/** The app's pictures get their address here, so a program can't name one of its own. */
function withPictures(markup: string): string {
  return markup.replaceAll(
    /<(?<tag>img|image)(?<rest>[^>]*) data-icon="(?<name>[^"]*)"/gu,
    (_, tag: string, rest: string, name: string) =>
      `<${tag}${rest} ${tag === "img" ? "src" : "href"}="${ORIGIN}/picture/${encodeURIComponent(name.replaceAll("&amp;", "&"))}" data-icon="${name}"`,
  );
}

function sheetOf(items: readonly Shown[], { columns, width = PANEL.width }: Layout): string {
  const figures = items.map(
    ({ label, markup }, index) =>
      `<figure><div class="bg-muted/50 rounded-2xl"><div data-picture="${String(index)}" style="width:${String(width)}px">${withPictures(markup)}</div></div>${label ? `<figcaption class="text-muted-foreground text-xs">${label}</figcaption>` : ""}</figure>`,
  );

  return `<div id="sheet" style="grid-template-columns:repeat(${String(columns)},${String(width + EDGE * 2)}px)">${figures.join("")}</div>`;
}

async function layOut({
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

  await page.setViewportSize({ height: VIEW_HEIGHT, width: columns * (width + EDGE * 3) + 16 });

  await page.setContent(
    `<!doctype html><html class="${scheme}" style="color-scheme:${scheme}"><head><style>${styles}</style><style>${FONT_STYLES}</style></head><body class="bg-background text-foreground">${sheetOf(items, layout)}</body></html>`,
    { waitUntil: "load" },
  );

  await page.evaluate(
    async (touched) => {
      for (const [index, ids] of touched.entries()) {
        for (const id of ids) {
          document
            .querySelector(`[data-picture="${String(index)}"] [id="${CSS.escape(id)}"]`)
            ?.setAttribute("data-ring", "");
        }
      }

      const pictures = [
        ...document.querySelectorAll<Element & { decode: () => Promise<void> }>("[data-icon]"),
      ];

      await Promise.all([
        document.fonts.ready,
        ...pictures.map((picture) =>
          picture.decode().catch(() => {
            picture.setAttribute("data-missing", "");
          }),
        ),
      ]);
    },
    items.map(({ touched = [] }) => [...touched]),
  );
}

function createStage(browser: Browser, loadPicture: LoadPicture): Stage {
  const pages = new Map<string, Promise<Page>>();

  const openPage = async ({ scale = 1, scheme = "light" }: Layout): Promise<Page> => {
    // Nothing in what's drawn may run. What we evaluate from outside still does.
    const context = await browser.newContext({
      colorScheme: scheme,
      deviceScaleFactor: scale,
      javaScriptEnabled: false,
      reducedMotion: "reduce",
    });

    await context.route("**/*", (route) => serve(route, loadPicture));
    return context.newPage();
  };

  const pageFor = (layout: Layout): Promise<Page> => {
    const key = `${layout.scheme ?? "light"} ${String(layout.scale ?? 1)}`;
    const page = pages.get(key) ?? openPage(layout);
    pages.set(key, page);
    return page;
  };

  // They share a page, so whoever asks at the same time waits in line, or two photographs come out the same.
  let line: Promise<unknown> = Promise.resolve();

  const inLine = <T>(work: () => Promise<T>): Promise<T> => {
    const mine = line.then(work);
    line = mine.catch(() => null);
    return mine;
  };

  const call = async <T>({
    argument,
    items,
    layout,
    name,
    tall = false,
  }: {
    argument?: unknown;
    items: readonly Shown[];
    layout: Layout;
    name: PageCall;
    tall?: boolean;
  }): Promise<T> => {
    const page = await pageFor(layout);
    await layOut({ items, layout, page });
    await page.evaluate(await loadPageScripts());

    if (tall) {
      const height = await page.evaluate(() => document.documentElement.scrollHeight);

      await page.setViewportSize({
        height: Math.min(MOST_PAGE_HEIGHT, height),
        width: page.viewportSize()?.width ?? PANEL.width,
      });
    }

    return page.evaluate<T>(`drawingPage.${name}(${JSON.stringify(argument) ?? ""})`);
  };

  const oneColumn = { columns: 1 };
  const toItems = (markups: readonly string[]) => markups.map((markup) => ({ markup }));

  return {
    flatten: (markups) =>
      inLine(async () => {
        const side = (scheme: "dark" | "light") =>
          call<FlatPicture[]>({
            items: toItems(markups),
            layout: { columns: FLAT_COLUMNS, scheme },
            name: "flattenPage",
          });

        const day = await side("light");
        const night = await side("dark");

        return day.flatMap((one, index) => {
          const other = night[index];
          return other ? [{ day: one, night: other }] : [];
        });
      }),
    hints: (markups) =>
      inLine(async () => {
        const found = await call<Finding[]>({
          items: toItems(markups),
          layout: oneColumn,
          name: "hintsOfPage",
          tall: true,
        });

        const byHint = Map.groupBy(found, ({ what }) => what);

        return [...byHint].map(
          ([what, where]) =>
            `in ${[...new Set(where.map(({ index }) => index + 1))].join(", ")}: ${what}`,
        );
      }),
    measure: (markups) =>
      inLine(async () => {
        const found = await call<Finding[]>({
          argument: PANEL,
          items: toItems(markups),
          layout: oneColumn,
          name: "measurePage",
        });

        return [...new Set(found.map(({ what }) => what))];
      }),
    middles: (markups, id) =>
      inLine(() =>
        call<(Point | null)[]>({
          argument: id,
          items: toItems(markups),
          layout: oneColumn,
          name: "middlesOf",
        }),
      ),
    shoot: (items, layout) =>
      inLine(async () => {
        const page = await pageFor({ scale: 2, ...layout });
        await layOut({ items, layout, page });
        return page.locator("#sheet").screenshot({ type: "png" });
      }),
  };
}

/** Opens a browser to lay pictures out with the app's styles, and closes it when `work` ends. */
export async function withStage<T>(
  loadPicture: LoadPicture,
  work: (stage: Stage) => Promise<T>,
): Promise<T> {
  const browser = await launchBrowser();

  try {
    return await work(createStage(browser, loadPicture));
  } finally {
    await browser.close();
  }
}
