import { createHash } from "node:crypto";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { type Browser, type Page } from "@playwright/test";
import sharp from "sharp";
import { waitForNetworkIdle, watchNetwork } from "../verify/network-quiet.mts";
import { DEMO_SETTLE_MS, pressThrough } from "./demo-step.mts";

export const STILLS_ROOT =
  process.env.ZOONK_STILLS_ROOT ?? resolve(import.meta.dirname, "../../apps/main");
const LIGHTEST_INK = 200;
const MAX_FRAME_BYTES = 8_000_000;

export const MAX_HEIGHT = 844;
const QUALITY = 75;
const THEMES = ["light", "dark"] as const;

export type Theme = (typeof THEMES)[number];
type StillFile = { height: number; src: string; width: number };

/**
 * On a dark field a piece is one step up from the app's own dark page, so the capture draws the screen
 * on that surface (`--st-surface` in `posters.css`).
 */
export const DARK_PIECE_SURFACE = ":root { --background: #15171f; }";

const CAPTURE_IDLE_MS = 30_000;

const HASH_LENGTH = 8;

export async function saveFrame({
  file,
  height,
  image,
  width,
}: {
  file: string;
  height: number;
  image: Buffer;
  width: number;
}) {
  const composed = sharp(image);

  const [{ channels }, info] = await Promise.all([composed.stats(), composed.metadata()]);

  if (channels.every(({ min }) => min > LIGHTEST_INK)) {
    throw new Error(`Empty frame: ${file}`);
  }

  if (
    info.width !== width ||
    info.height !== height ||
    info.channels !== 3 ||
    info.format !== "png" ||
    image.length > MAX_FRAME_BYTES
  ) {
    throw new Error(`Unexpected output size or channels for ${file}`);
  }

  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, image);
}

/**
 * Saves a still under a name that carries its content's hash, such as `mock-result/en-light-w470-
 * 3f9a1c2e.webp`, so a new capture gets a new address that no image cache has seen. The capture it
 * replaces is deleted.
 */
export async function save({
  image,
  name,
  root = STILLS_ROOT,
}: {
  image: Buffer;
  name: string;
  /** The app whose pages draw it. */
  root?: string;
}): Promise<StillFile> {
  const webp = await sharp(image).webp({ quality: QUALITY }).toBuffer();
  const { height, width } = await sharp(webp).metadata();
  const hash = createHash("sha256").update(webp).digest("hex").slice(0, HASH_LENGTH);
  const file = `${name}-${hash}.webp`;
  const stills = join(root, "public/marketing/stills");
  const folder = join(stills, dirname(name));

  const earlier = new RegExp(
    `^${RegExp.escape(basename(name))}-[0-9a-f]{${HASH_LENGTH}}\\.webp$`,
    "u",
  );

  await mkdir(folder, { recursive: true });
  const files = await readdir(folder);

  await Promise.all(
    files
      .filter((entry) => earlier.test(entry) && entry !== basename(file))
      .map((entry) => rm(join(folder, entry))),
  );

  await writeFile(join(stills, file), webp);
  return { height, src: `/marketing/stills/${file}`, width };
}

export type Size = { height?: number; width: number };

const HTTP_CLIENT_ERROR = 400;
const CAPTURE_ASSETS = new Set(["stylesheet", "image", "font"]);

export async function loadCapture(page: Page, url: string) {
  const failures: string[] = [];

  page.on("response", (response) => {
    if (
      CAPTURE_ASSETS.has(response.request().resourceType()) &&
      response.status() >= HTTP_CLIENT_ERROR
    ) {
      failures.push(`${response.status()} ${response.url()}`);
    }
  });

  page.on("pageerror", (error) => failures.push(error.message));

  page.on("requestfailed", (request) => {
    if (CAPTURE_ASSETS.has(request.resourceType())) {
      failures.push(`${request.failure()?.errorText} ${request.url()}`);
    }
  });

  // A page that broke still draws something: its error, which would become the picture.
  page.on("pageerror", (error) => failures.push(error.message));

  const response = await page.goto(url);

  if (!response?.ok()) {
    throw new Error(`Cannot capture ${url}: ${response?.status() ?? "no response"}`);
  }

  return async (options?: Parameters<Page["screenshot"]>[0]) => {
    const image = await page.screenshot(options);

    if (failures.length > 0) {
      throw new Error(`${url} failed while it was captured: ${failures.join(", ")}`);
    }

    return image;
  };
}

export async function blurFocus(page: Page) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  });
}

export async function runJobs<Job>({
  atOnce,
  jobs,
  run,
}: {
  atOnce: number;
  jobs: readonly Job[];
  run: (job: Job) => Promise<void>;
}) {
  const queue = jobs.values();

  await Promise.all(
    Array.from({ length: atOnce }, async () => {
      for (const job of queue) {
        // oxlint-disable-next-line no-await-in-loop -- A fixed number of browser pages at once.
        await run(job);
      }
    }),
  );
}

export function sorted<Value>(record: Record<string, Value>): Record<string, Value> {
  return Object.fromEntries(Object.entries(record).toSorted(([a], [b]) => a.localeCompare(b)));
}

export async function openScreen({
  base,
  browser,
  locale,
  moving = false,
  scale,
  screen,
  size,
  theme,
}: {
  base: string;
  browser: Browser;
  locale: string;
  moving?: boolean;
  scale: number;
  screen: string;
  size: Size;
  theme: Theme;
}) {
  // A phone's touch screen: its controls' sizes, and no keycaps, which only a keyboard shows.
  const context = await browser.newContext({
    colorScheme: theme,
    deviceScaleFactor: scale,
    hasTouch: true,
    isMobile: true,
    reducedMotion: moving ? "no-preference" : "reduce",
    viewport: { height: size.height ?? MAX_HEIGHT, width: size.width },
  });

  const page = await context.newPage();
  const network = watchNetwork(page);
  const url = `${base}/${locale}/demo/${screen}`;
  const screenshot = await loadCapture(page, url);

  if (!(await waitForNetworkIdle(page, network, { timeoutMs: CAPTURE_IDLE_MS }))) {
    throw new Error(`${url} still had requests open after ${CAPTURE_IDLE_MS} ms`);
  }

  // Next's development badge, should the script run against `pnpm dev`.
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });

  if (theme === "dark") {
    await page.addStyleTag({ content: DARK_PIECE_SURFACE });
  }

  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(DEMO_SETTLE_MS);
  await pressThrough(page);

  await blurFocus(page);

  return { context, page, screenshot };
}

const LEAST_GAP = 16;

/** Where nothing is drawn, from the top down, as a start and an end for each: a page may end a picture there. */
export function measureGaps(page: Page): Promise<number[]> {
  return page.evaluate((least) => {
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const boxes: DOMRect[] = [];

    for (let node = texts.nextNode(); node; node = texts.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(node);

      if (node.textContent?.trim() && node.parentElement?.checkVisibility()) {
        boxes.push(...range.getClientRects());
      }
    }

    const drawn = document.querySelectorAll(
      "svg, img, button, input, textarea, [data-slot=button], [data-bottom-bar]",
    );

    boxes.push(...[...drawn].map((node) => node.getBoundingClientRect()));

    const { gaps } = boxes
      .filter(({ height, width }) => height > 1 && width > 1)
      .toSorted((one, other) => one.top - other.top)
      .reduce<{ bottom: number; gaps: number[] }>(
        ({ bottom, gaps: found }, box) => ({
          bottom: Math.max(bottom, box.bottom),
          gaps:
            box.top - bottom >= least && box.top <= innerHeight
              ? [...found, Math.ceil(bottom), Math.floor(box.top)]
              : found,
        }),
        { bottom: 0, gaps: [] },
      );

    return gaps;
  }, LEAST_GAP);
}

/**
 * Where the screen's own content ends, from the content's top: the lowest of its children, since
 * a screen's first child can be only its title (Memory's), and a wrapper drawn as `contents` has
 * no box of its own.
 */
export function measureContentHeight(page: Page): Promise<number | null> {
  return page.evaluate(() => {
    const root = document.querySelector("[data-slot=demo-content]");
    const top = root?.getBoundingClientRect().top ?? 0;

    const boxes = [...(root?.querySelectorAll(":scope > *, :scope > * > *") ?? [])]
      .map((node) => node.getBoundingClientRect())
      .filter((rect) => rect.height > 0);

    return boxes.length > 0 ? Math.max(...boxes.map((rect) => rect.bottom)) - top : null;
  });
}
