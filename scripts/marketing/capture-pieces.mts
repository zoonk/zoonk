/**
 * The public site's pieces (`pieces.ts`): each product screen captured once at a phone's width, whole
 * or cut to the part its piece shows.
 */
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Browser, type Page } from "@playwright/test";
import { CAST, getCastName } from "../../apps/main/src/lib/public/cast.ts";
import {
  DRAWING_PIECES,
  SCENE_PIECES,
  SCREEN_PIECES,
  type ScreenPieceSpec,
  TOOL_PIECES,
} from "../../apps/main/src/lib/public/pieces.ts";
import {
  MAX_HEIGHT,
  type Theme,
  measureContentHeight,
  openScreen,
  save,
} from "./still-capture.mts";
import { clearBelow, clearMarks, measureLines, measureMarks } from "./still-crops.mts";
import { captureArt, captureMotion } from "./store/capture-art.mts";
import { captureScenes } from "./store/capture-scenes.mts";

const THEMES = ["light", "dark"] as const;
const WIDTH = 360;
const SCALE = 3;

/** Room kept around a piece's part and under its `through` element, the screen's own margin. */
const PART_MARGIN = 16;

type StillFile = Awaited<ReturnType<typeof save>>;
export type Shots = Record<Theme, StillFile>;

/** The box around every element `selector` names, such as a result's picture, title and numbers. */
async function unionBox(page: Page, selector: string) {
  const boxes = await page.locator(selector).evaluateAll((nodes) =>
    nodes
      .map((node) => node.getBoundingClientRect())
      .filter((rect) => rect.height > 0)
      .map((rect) => ({ bottom: rect.bottom, top: rect.top })),
  );

  if (boxes.length === 0) {
    return null;
  }

  const top = Math.min(...boxes.map((box) => box.top));
  return { height: Math.max(...boxes.map((box) => box.bottom)) - top, y: top };
}

async function captureScreen({
  base,
  browser,
  locale,
  name,
  spec,
  theme,
}: {
  base: string;
  browser: Browser;
  locale: string;
  name: string;
  spec: ScreenPieceSpec;
  theme: Theme;
}): Promise<StillFile> {
  const { cut, height: screenHeight = MAX_HEIGHT, moving, part, screen, through } = spec;
  const size = { height: screenHeight, width: WIDTH };

  const { context, page, screenshot } = await openScreen({
    base,
    browser,
    locale,
    moving,
    scale: SCALE,
    screen,
    size,
    theme,
  });

  const box = await page.locator("[data-slot=demo-content]").boundingBox();

  if (!box) {
    throw new Error(`${locale}/${screen} has no demo content`);
  }

  const partBox = part ? await unionBox(page, part) : null;
  const throughBox = through ? await page.locator(through).first().boundingBox() : null;
  const contentHeight = await measureContentHeight(page);
  const lines = await measureLines(page);
  const marks = await measureMarks(page);

  const natural = Math.min(
    contentHeight ?? box.height,
    box.height,
    screenHeight - box.y,
    cut ?? screenHeight,
  );

  // A screen ends with its last line and the screen's margin, not its empty room under it.
  const lastLine = Math.max(
    ...lines.filter((line) => line.bottom <= natural).map((line) => line.bottom),
  );

  const edge = Number.isFinite(lastLine) ? Math.min(natural, lastLine + PART_MARGIN) : natural;

  const throughEnd = throughBox && throughBox.y + throughBox.height + PART_MARGIN - box.y;

  const cutAt = clearBelow({
    edge: throughEnd ? Math.min(throughEnd, cut ?? throughEnd) : edge,
    lines,
  });

  // Where the cut ends the screen early, it ends on the last thing kept, never on a divider under it.
  const kept = Math.max(
    0,
    ...lines.filter((line) => line.bottom <= cutAt).map((line) => line.bottom),
  );

  const end = contentHeight ?? box.height;
  const height = cutAt < end - PART_MARGIN ? clearMarks({ edge: cutAt, kept, marks }) : cutAt;

  const clip = partBox
    ? {
        height: partBox.height + 2 * PART_MARGIN,
        width: box.width,
        x: box.x,
        y: partBox.y - PART_MARGIN,
      }
    : { height, width: box.width, x: box.x, y: box.y };

  const image = await screenshot({ clip });
  await context.close();

  return save({ image, name: `${name}/${locale}-${theme}` });
}

/** One capture run per screen and language, for the script to take a few at a time. */
export function screenJobs({
  base,
  browser,
  locales,
}: {
  base: string;
  browser: Browser;
  locales: readonly string[];
}) {
  return Object.entries(SCREEN_PIECES).flatMap(([name, spec]) =>
    locales.map((locale) => ({
      locale,
      name,
      run: async () => {
        const [light, dark] = await Promise.all(
          THEMES.map((theme) => captureScreen({ base, browser, locale, name, spec, theme })),
        );

        if (!light || !dark) {
          throw new Error(`${locale}/${name} is missing a theme`);
        }

        return { dark, light };
      },
    })),
  );
}

async function inFolder<Result>(run: (folder: string) => Promise<Result>): Promise<Result> {
  const folder = await mkdtemp(join(tmpdir(), "zoonk-pieces-"));

  try {
    return await run(folder);
  } finally {
    await rm(folder, { force: true, recursive: true });
  }
}

/** One language's lessons, calls and tests mid-answer, captured as the stores' pictures are. */
export async function captureScenePieces({
  base,
  browser,
  locale,
}: {
  base: string;
  browser: Browser;
  locale: string;
}): Promise<Record<string, Shots>> {
  const themes = await Promise.all(
    THEMES.map((theme) =>
      inFolder(async (out) => {
        const only = Object.values(SCENE_PIECES);
        await captureScenes({ base, browser, locale, markets: [], only, out, theme });

        return Promise.all(
          Object.entries(SCENE_PIECES).map(async ([name, scene]) => {
            const image = await readFile(join(out, `${scene}.png`));
            return [name, await save({ image, name: `${name}/${locale}-${theme}` })] as const;
          }),
        );
      }),
    ),
  );

  const [light, dark] = themes.map((files) => new Map(files));

  return Object.fromEntries(
    Object.keys(SCENE_PIECES).map((name) => {
      const files = { dark: dark?.get(name), light: light?.get(name) };

      if (!files.dark || !files.light) {
        throw new Error(`${locale}/${name} is missing a theme`);
      }

      return [name, { dark: files.dark, light: files.light }];
    }),
  );
}

/** Real lessons' drawings with no words in them, the same in every language. */
export async function captureDrawings({
  base,
  browser,
}: {
  base: string;
  browser: Browser;
}): Promise<Record<string, Shots>> {
  const drawings = await Promise.all(
    Object.entries(DRAWING_PIECES).map(async ([name, drawing]) => {
      const [light, dark] = await Promise.all(
        THEMES.map(async (theme) => {
          const { context, page, screenshot } = await openScreen({
            base,
            browser,
            locale: "en",
            scale: SCALE,
            screen: `drawing-${drawing}`,
            size: { width: WIDTH },
            theme,
          });

          const clip = await page.locator("[data-drawing-piece]").boundingBox();

          if (!clip) {
            throw new Error(`No drawing for ${name}`);
          }

          const image = await screenshot({ clip });
          await context.close();
          return save({ image, name: `${name}/${theme}` });
        }),
      );

      if (!light || !dark) {
        throw new Error(`${name} is missing a theme`);
      }

      return [name, { dark, light }] as const;
    }),
  );

  return Object.fromEntries(drawings);
}

/** The lesson tools and the cast, the same in every language. Returns the cast's drawings by name. */
export async function captureTools({ base, browser }: { base: string; browser: Browser }) {
  return inFolder(async (root) => {
    const [light, dark] = await Promise.all(
      THEMES.map(async (theme) => {
        const out = join(root, theme, "art");
        await captureArt({ base, browser, out, theme });
        await captureMotion({ base, browser, out, theme });
        const lesson = { base, browser, locale: "en", markets: [], only: ["lesson"], theme };
        await captureScenes({ ...lesson, out: join(root, theme, "en") });

        return new Map(
          await Promise.all(
            Object.entries(TOOL_PIECES).map(async ([name, tool]) => {
              const image = await readFile(join(out, `${tool}.png`));
              return [name, await save({ image, name: `${name}/${theme}` })] as const;
            }),
          ),
        );
      }),
    );

    const tools = Object.fromEntries(
      Object.keys(TOOL_PIECES).map((name) => {
        const files = { dark: dark?.get(name), light: light?.get(name) };

        if (!files.dark || !files.light) {
          throw new Error(`${name} is missing a theme`);
        }

        return [name, { dark: files.dark, light: files.light }];
      }),
    );

    const cast = Object.fromEntries(
      await Promise.all(
        CAST.map(async (pose) => {
          const name = getCastName(pose);
          const file = join(root, "light", "art", `site-${name}.svg`);
          return [name, await readFile(file, "utf8")] as const;
        }),
      ),
    );

    return { cast, tools };
  });
}
