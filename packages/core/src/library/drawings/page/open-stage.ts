import "server-only";
import { type Browser, type Page } from "playwright-core";
import { launchBrowser } from "./launch-browser";
import { loadPageScripts } from "./load-scripts";
import { type FlatPicture } from "./scripts/flat-picture";
import { type Finding } from "./scripts/measure";
import { type Point } from "./scripts/svg-path";
import { type Layout, type LoadPicture, PANEL, type Shown, layOut, serve } from "./sheet";

const MOST_PAGE_HEIGHT = 16_000;
const FLAT_COLUMNS = 6;
const ONE_COLUMN = { columns: 1 };

/** The largest drawings take a few seconds here, and a server is slower. */
const LIMIT_MS = 60_000;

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

function toItems(markups: readonly string[]): Shown[] {
  return markups.map((markup) => ({ markup }));
}

/** A page stuck in a loop answers nothing, not even a close, so its browser goes with it. */
async function withinLimit<T>(browser: Browser, work: () => Promise<T>): Promise<T> {
  const late = Promise.withResolvers<never>();

  const timer = setTimeout(() => {
    late.reject(new Error(`A drawing's page took more than ${String(LIMIT_MS / 1000)} seconds`));
    void browser.close();
  }, LIMIT_MS);

  try {
    return await Promise.race([work(), late.promise]);
  } finally {
    clearTimeout(timer);
  }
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
    const mine = line.then(() => withinLimit(browser, work));

    line = mine.then(
      () => null,
      () => null,
    );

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

  const flattenIn = (scheme: "dark" | "light", markups: readonly string[]) =>
    call<FlatPicture[]>({
      items: toItems(markups),
      layout: { columns: FLAT_COLUMNS, scheme },
      name: "flattenPage",
    });

  return {
    flatten: (markups) =>
      inLine(async () => {
        // Each has a page of its own.
        const [day, night] = await Promise.all([
          flattenIn("light", markups),
          flattenIn("dark", markups),
        ]);

        return day.flatMap((one, index) => {
          const other = night[index];
          return other ? [{ day: one, night: other }] : [];
        });
      }),
    hints: (markups) =>
      inLine(async () => {
        const found = await call<Finding[]>({
          items: toItems(markups),
          layout: ONE_COLUMN,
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
          layout: ONE_COLUMN,
          name: "measurePage",
        });

        return [...new Set(found.map(({ what }) => what))];
      }),
    middles: (markups, id) =>
      inLine(() =>
        call<(Point | null)[]>({
          argument: id,
          items: toItems(markups),
          layout: ONE_COLUMN,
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

/**
 * A browser takes hundreds of megabytes, and one server on Vercel makes many lessons at once, so
 * each waits its turn for a few seconds instead of running out of memory.
 */
const MOST_BROWSERS = 4;
const lanes: Promise<unknown>[] = Array.from({ length: MOST_BROWSERS }, () => Promise.resolve());
let turn = 0;

function inLane<T>(work: () => Promise<T>): Promise<T> {
  const lane = turn;
  turn = (turn + 1) % MOST_BROWSERS;

  const mine = Promise.resolve(lanes[lane]).then(work);

  lanes[lane] = mine.then(
    () => null,
    () => null,
  );

  return mine;
}

/** Opens a browser to lay pictures out with the app's styles, and closes it when `work` ends. */
export function withStage<T>(
  loadPicture: LoadPicture,
  work: (stage: Stage) => Promise<T>,
): Promise<T> {
  return inLane(async () => {
    const browser = await launchBrowser();

    try {
      return await work(createStage(browser, loadPicture));
    } finally {
      await browser.close();
    }
  });
}
