/**
 * Opening a demo screen at a plate's width and theme, and saving its capture under the content's
 * hash.
 */
import { createHash } from "node:crypto";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { type Browser, type Page } from "@playwright/test";
import sharp from "sharp";
import { waitForNetworkIdle, watchNetwork } from "../verify/network-quiet.mts";

export const STILLS_ROOT =
  process.env.ZOONK_STILLS_ROOT ?? resolve(import.meta.dirname, "../../apps/main");
const LIGHTEST_INK = 200;
const MAX_FRAME_BYTES = 8_000_000;
const STILLS = join(STILLS_ROOT, "public/marketing/stills");

/** Device pixels for each CSS pixel of a capture: sharp on a laptop's and most phones' screens. */
const SCALE = 2;

export const MAX_HEIGHT = 844;
const QUALITY = 75;
const THEMES = ["light", "dark"] as const;

export type Theme = (typeof THEMES)[number];
type StillFile = { height: number; src: string; width: number };

/**
 * A plate is one step up from a dark page (the public site's `--st-surface`), so a dark plate
 * capture draws the screen on that surface, and no darker rectangle shows inside the ring.
 */
const DARK_PLATE_SURFACE = ":root { --background: oklch(0.205 0.007 270); }";

/** Time for a late font or picture after the network goes quiet. */
const SETTLE_MS = 800;

const CAPTURE_IDLE_MS = 30_000;

/** How much of a still's content hash its file name carries. */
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
export async function save({ image, name }: { image: Buffer; name: string }): Promise<StillFile> {
  const webp = await sharp(image).webp({ quality: QUALITY }).toBuffer();
  const { height, width } = await sharp(webp).metadata();
  const hash = createHash("sha256").update(webp).digest("hex").slice(0, HASH_LENGTH);
  const file = `${name}-${hash}.webp`;
  const folder = join(STILLS, dirname(name));
  const prefix = `${basename(name)}-`;

  await mkdir(folder, { recursive: true });
  const earlier = await readdir(folder);

  await Promise.all(
    earlier
      .filter((entry) => entry.startsWith(prefix) && entry !== basename(file))
      .map((entry) => rm(join(folder, entry))),
  );

  await writeFile(join(STILLS, file), webp);
  return { height, src: `/marketing/stills/${file}`, width };
}

/**
 * A screen that opens on a step before the one it shows, such as a result's stars before its
 * feedback, says how many times to press Enter, the product's own way to the next step.
 */
async function pressThrough(page: Page) {
  const marker = page.locator("[data-still-enter]").first();
  const marked = (await marker.count()) > 0;
  const presses = marked ? Number(await marker.evaluate((node) => node.dataset.stillEnter)) : 0;

  for (let press = 0; press < presses; press += 1) {
    // oxlint-disable-next-line no-await-in-loop -- Each press waits for the step it opens.
    await page.keyboard.press("Enter");
    // oxlint-disable-next-line no-await-in-loop -- As above.
    await page.waitForTimeout(SETTLE_MS);
  }
}

export type Size = { cut?: number; width: number };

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

  page.on("requestfailed", (request) => {
    if (CAPTURE_ASSETS.has(request.resourceType())) {
      failures.push(`${request.failure()?.errorText} ${request.url()}`);
    }
  });

  const response = await page.goto(url);

  if (!response?.ok()) {
    throw new Error(`Cannot capture ${url}: ${response?.status() ?? "no response"}`);
  }

  return async (options?: Parameters<Page["screenshot"]>[0]) => {
    const image = await page.screenshot(options);

    if (failures.length > 0) {
      throw new Error(`Failed assets for ${url}: ${failures.join(", ")}`);
    }

    return image;
  };
}

/** Opens a screen at its plate's width, drawn on the plate's surface when dark. */
export async function openScreen({
  base,
  browser,
  locale,
  scale = SCALE,
  screen,
  size,
  theme,
}: {
  base: string;
  browser: Browser;
  locale: string;
  scale?: number;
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
    reducedMotion: "reduce",
    viewport: { height: MAX_HEIGHT, width: size.width },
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
    await page.addStyleTag({ content: DARK_PLATE_SURFACE });
  }

  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(SETTLE_MS);
  await pressThrough(page);

  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  });

  return { context, page, screenshot };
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
