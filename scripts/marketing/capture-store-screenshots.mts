/* oxlint-disable no-console -- Report each file written by the CLI. */
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { type Browser, type Page, chromium } from "@playwright/test";
import sharp from "sharp";
import { z } from "zod";
import { PLATES } from "../../apps/main/src/lib/public/plate-stills.ts";
import { STORE_FRAMES } from "../../apps/main/src/lib/public/store-frames.ts";
import { SUPPORTED_LOCALES } from "../../packages/utils/src/locale.ts";
import { captureScreen } from "./capture-plates.mts";
import { openScreen } from "./still-capture.mts";

const LIGHTEST_INK = 200;
const PHONE_WIDTH = 360;
const TABLET_COLUMN = 600;
const MEASURE_HEIGHT = 1400;
const IPAD_TASK_WIDTH = 500;
const IPAD_MAP_SHARE = 0.6;
const MAP_SHARE = 0.95;

const DEVICES = [
  { height: 2622, id: "iphone", screen: PHONE_WIDTH, store: "apple", viewport: 402, width: 1206 },
  { height: 2752, id: "ipad", screen: 704, store: "apple", viewport: 774, width: 2064 },
  { height: 2560, id: "phone", screen: PHONE_WIDTH, store: "play", viewport: 450, width: 1440 },
  {
    height: 2560,
    id: "tablet-7",
    screen: TABLET_COLUMN,
    store: "play",
    viewport: 720,
    width: 1440,
  },
  { height: 1440, id: "tablet-10", screen: 920, store: "play", viewport: 1280, width: 2560 },
  { height: 500, id: "feature", screen: 0, store: "play", viewport: 1024, width: 1024 },
] as const;

type Device = (typeof DEVICES)[number];
type Frame = (typeof STORE_FRAMES)[number];
type Job = { device: Device; frame: Frame | null; locale: string; name: string };
const PARALLEL = 4;

const { values } = parseArgs({
  options: {
    base: { type: "string" },
    device: { multiple: true, type: "string" },
    frame: { multiple: true, type: "string" },
    locale: { multiple: true, type: "string" },
    out: { type: "string" },
  },
});

const base = z.url().parse(values.base).replace(/\/$/u, "");
const out = z.string().min(1).parse(values.out);

const locales = z.array(z.enum(SUPPORTED_LOCALES)).parse(values.locale ?? SUPPORTED_LOCALES);
const deviceIds = DEVICES.map((device) => device.id);
const selected = z.array(z.enum(deviceIds)).parse(values.device ?? deviceIds);

const frames = STORE_FRAMES.map((frame, index) => ({
  frame,
  number: String(index + 1).padStart(2, "0"),
}));

const ids = ["feature", ...frames.flatMap(({ frame, number }) => [frame.id, number])];
const requested = z.array(z.enum(ids)).parse(values.frame ?? ids);

function jobsFor(locale: string): Job[] {
  return DEVICES.filter(({ id }) => selected.includes(id)).flatMap((device): Job[] => {
    if (device.id === "feature") {
      return requested.includes("feature")
        ? [{ device, frame: null, locale, name: "01-feature" }]
        : [];
    }

    return frames
      .filter(({ frame, number }) => requested.includes(frame.id) || requested.includes(number))
      .map(({ frame, number }) => ({ device, frame, locale, name: `${number}-${frame.id}` }));
  });
}

type PlateSize = { height: number; width: number };

function cropFor({ device, id, plate }: { device: Device; id: Frame["id"]; plate: PlateSize }) {
  const wide = device.id === "tablet-10";
  const tall = device.id === "iphone" || device.id === "tablet-7";

  const libraryHeader =
    device.id === "ipad" ? "[data-slot=mind-maps-tabs]" : "[data-slot=detail-hero]";

  const end = {
    exams: "[data-slot=step-card]",
    lesson: "[data-slot=lesson-stage]",
    map: wide || tall ? "[data-slot=detail-layout]" : libraryHeader,
    mistakes: tall ? "[data-slot=mistake-entry]:nth-child(2)" : "[data-slot=mistake-entry]",
    notes: "[data-slot=onboarding-column] ul",
    plan: tall ? "[data-slot=today-set]" : "[data-slot=stop-row]:nth-child(4)",
    speaking: "[data-slot=step-card]",
    tutor: ":scope > div",
  }[id];

  const width =
    wide && (id === "map" || id === "plan" || id === "exams") ? TABLET_COLUMN : device.screen;

  const height = Math.floor((plate.height * width) / plate.width);

  const stackedMap = id === "map" && !wide;
  const mapWidth = device.id === "ipad" ? IPAD_MAP_SHARE : MAP_SHARE;
  const minLibraryShare = 0.25;
  const mapColumns = 18;
  const limit = stackedMap ? Math.max(height * minLibraryShare, height - width * mapWidth) : height;
  const max = width / (stackedMap ? mapColumns : 12);

  const pinned = id === "lesson" || id === "speaking";

  return { end, height, id, limit, max, pinned, width };
}

// Fit browser text to the plate, keeping the last row and the feedback whole.
function fitProduct({ end, height, id, limit, max, pinned }: ReturnType<typeof cropFor>) {
  const content = document.querySelector("[data-slot=demo-content]");

  if (!content) {
    throw new Error("Missing demo content");
  }

  const first = id === "tutor" ? content.querySelector("[data-slot=learner-bubble]") : content;
  const last = content.querySelector(end);
  const bar = id === "map" ? null : content.querySelector("[data-slot=bottom-bar]");

  const title = content.querySelector(
    id === "map" ? "[data-slot=detail-title]" : "[data-slot=step-title-number]",
  );

  const line = document.createRange();

  if (title) {
    line.selectNodeContents(title);
  }

  if (!first || !last) {
    throw new Error(`Missing ${id} content at ${location.pathname}`);
  }

  const root = document.documentElement;
  const quarter = 0.25;
  const inset = id === "notes" ? 2 : quarter;

  for (let size = max; size >= 10; size -= quarter) {
    root.style.fontSize = `${size}px`;
    const top = first.getBoundingClientRect().top;
    const bottom = last.getBoundingClientRect().bottom;
    const barHeight = bar?.getBoundingClientRect().height ?? 0;
    const cut = Math.ceil(bottom - top + barHeight + size * inset);

    if (cut <= limit && root.scrollWidth <= innerWidth && line.getClientRects().length <= 1) {
      last
        .querySelector("[data-slot=mind-maps-tabs] [aria-current=page]")
        ?.scrollIntoView({ behavior: "instant", block: "nearest", inline: "center" });

      const row = last.matches("[data-slot=stop-row], [data-slot=mistake-entry]");
      const edge = row ? Math.floor(bottom - top) - 1 : cut;
      return { height: pinned ? height : edge, y: Math.round(top) };
    }
  }

  throw new Error(`Cannot fit ${id} in ${height}px at ${location.pathname}`);
}

type ProductCapture = {
  browser: Browser;
  device: Device;
  frame: Frame;
  locale: string;
  plate: PlateSize;
};

async function productPicture({ browser, device, frame, locale, plate }: ProductCapture) {
  const screen = frame.id === "tutor" ? "store-tutor" : PLATES[frame.plate].screen;
  const bounds = cropFor({ device, id: frame.id, plate });
  const { width, height } = bounds;

  const { context, page } = await openScreen({
    base,
    browser,
    locale,
    scale: Math.ceil(((device.width / device.viewport) * plate.width) / width),
    screen,
    size: { width },
    theme: "light",
  });

  // Keep the sticky composer below both answers, including on the tallest tablet.
  await page.setViewportSize({ height: Math.max(MEASURE_HEIGHT, height * 2), width });

  if (frame.id === "lesson") {
    await page.locator("[data-slot=verdict-bar]").waitFor();
  }

  if (frame.id === "tutor") {
    await page.locator("[data-slot=learner-bubble]").nth(1).waitFor();
  }

  const crop = await page.evaluate(fitProduct, bounds);

  if (bounds.pinned) {
    await page.setViewportSize({ height, width });
  }

  const picture = await page.screenshot({ animations: "disabled", clip: { ...crop, width, x: 0 } });
  await context.close();
  return picture;
}

function fitTitle(title: HTMLElement, id: string) {
  const accent = title.querySelector("em");

  if (!accent || accent !== title.lastChild) {
    throw new Error("The headline must end on its highlighted phrase");
  }

  if (id === "plan" && title.firstChild instanceof Text) {
    title.firstChild.data = title.firstChild.data.replace(/(?<=[.。])\s*/u, "\n");
  } else if (id !== "feature") {
    accent.style.display = "block";
  }

  const max = Number(getComputedStyle(title).fontSize.replace("px", ""));
  const step = 0.25;

  for (let size = max; size >= max / 3; size -= step) {
    title.style.fontSize = `${size}px`;

    if (title.scrollWidth <= title.clientWidth) {
      return;
    }
  }

  throw new Error(`Caption overflow: ${title.textContent}`);
}

async function putPicture(plate: HTMLElement, url: string) {
  const scene = plate.parentElement;

  if (!scene) {
    throw new Error("Missing scene");
  }

  const image = new Image();
  image.src = url;
  await image.decode();
  plate.replaceChildren(image);
  const map = scene.querySelector<HTMLImageElement>(".st-map img");

  if (map) {
    map.loading = "eager";
    await map.decode();
    map.style.maxWidth = `${Number(map.getAttribute("width")) / devicePixelRatio}px`;
  }

  if (Math.round(image.getBoundingClientRect().width * devicePixelRatio) > image.naturalWidth) {
    throw new Error("Screen would be upscaled");
  }

  if (image.clientHeight > plate.clientHeight + 1 || scene.scrollHeight > scene.clientHeight + 1) {
    throw new Error("Product would be cut off");
  }
}

async function compose(browser: Browser, page: Page, { device, frame, locale }: Job) {
  const id = frame?.id ?? "feature";
  const tablet = device.id === "tablet-7" || device.id === "tablet-10";
  const section = page.locator(`[data-frame="${id}"]`);

  await section.evaluate(async (element, hideTitle) => {
    element.toggleAttribute("data-tablet", hideTitle);
    element.toggleAttribute("data-selected", true);
    await document.fonts.ready;
  }, tablet);

  if (!tablet) {
    await section.locator(".st-display").evaluate(fitTitle, id);
  }

  if (frame) {
    const scene = section.locator(".st-scene");

    if (frame.id === "exams") {
      const { image } = await captureScreen({
        base,
        browser,
        locale,
        part: device.id === "phone" || device.id === "ipad" ? "[data-slot=today-set]" : undefined,
        scale: 5,
        screen: PLATES.mockPlan.screen,
        size: { width: device.id === "ipad" ? IPAD_TASK_WIDTH : PHONE_WIDTH },
        theme: "light",
      });

      await scene
        .locator(".st-store-task")
        .evaluate(putPicture, `data:image/png;base64,${image.toString("base64")}`);
    }

    const target = scene.locator(".st-plate:not(.st-store-task)");

    const plate = await target.evaluate((node) => {
      node.replaceChildren();
      const { top, width } = node.getBoundingClientRect();
      return { height: innerHeight - top, width };
    });

    const picture = await productPicture({ browser, device, frame, locale, plate });
    await target.evaluate(putPicture, `data:image/png;base64,${picture.toString("base64")}`);
  }
}

async function capture(browser: Browser, job: Job) {
  const { device, locale, name } = job;
  const { height, width, viewport, store } = device;
  const scale = width / viewport;
  const folder = join(out, store, locale, device.id);
  const file = join(folder, `${name}.png`);

  const page = await browser.newPage({
    colorScheme: "light",
    deviceScaleFactor: scale,
    reducedMotion: "reduce",
    viewport: { height: Math.round(height / scale), width: viewport },
  });

  // Keep the static composition intact while inserting the live capture, without hydration.
  await page.route("**/*.js*", (route) => route.abort());

  await Promise.all([
    page.goto(`${base}/${locale}/demo/store`),
    mkdir(folder, { recursive: true }),
  ]);

  await compose(browser, page, job);

  const composed = sharp(await page.screenshot());
  const { channels } = await composed.stats();

  if (channels.every(({ min }) => min > LIGHTEST_INK)) {
    throw new Error(`Empty frame: ${file}`);
  }

  const result = await composed.removeAlpha().png().toFile(file);

  await page.close();

  if (result.width !== width || result.height !== height || result.channels !== 3) {
    throw new Error(`Unexpected output size or channels for ${file}`);
  }

  console.log(file);
}

const jobs = locales.flatMap((locale) => jobsFor(locale));

if (jobs.length === 0) {
  throw new Error("No matching frames");
}

const browser = await chromium.launch();

try {
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      for (let job = jobs.shift(); job; job = jobs.shift()) {
        // oxlint-disable-next-line no-await-in-loop -- Keep a fixed number of pages open at once.
        await capture(browser, job);
      }
    }),
  );
} finally {
  await browser.close();
}
