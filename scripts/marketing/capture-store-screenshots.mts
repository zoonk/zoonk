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

const PHONE = { lesson: 512, scale: 4, speaking: 428, width: 342 };
const TABLET = { lesson: 512, scale: 3, speaking: 396, width: 660 };
const WIDE = { lesson: 556, scale: 4, speaking: 420, width: 1080 };
const PHONE_MAP_WIDTH = 402;
const SCORE_WIDTH = 960;
const LIGHTEST_INK = 200;

const DEVICES = [
  { height: 2622, id: "iphone", layout: PHONE, store: "apple", viewport: 402, width: 1206 },
  { height: 2752, id: "ipad", layout: TABLET, store: "apple", viewport: 774, width: 2064 },
  { height: 2560, id: "phone", layout: PHONE, store: "play", viewport: 450, width: 1440 },
  { height: 2560, id: "tablet-7", layout: TABLET, store: "play", viewport: 720, width: 1440 },
  { height: 1440, id: "tablet-10", layout: WIDE, store: "play", viewport: 1280, width: 2560 },
  { height: 500, id: "feature", layout: null, store: "play", viewport: 1024, width: 1024 },
] as const;

type Device = (typeof DEVICES)[number];
type Layout = NonNullable<Device["layout"]>;
type Frame = (typeof STORE_FRAMES)[number];
type Job = { devices: Device[]; frame: Frame | null; locale: string; name: string };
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
  return [PHONE, TABLET, WIDE, null].flatMap((layout): Job[] => {
    const devices = DEVICES.filter(
      (device) => device.layout === layout && selected.includes(device.id),
    );

    if (devices.length === 0) {
      return [];
    }

    if (!layout) {
      return requested.includes("feature")
        ? [{ devices, frame: null, locale, name: "01-feature" }]
        : [];
    }

    return frames
      .filter(({ frame, number }) => requested.includes(frame.id) || requested.includes(number))
      .map(({ frame, number }) => ({ devices, frame, locale, name: `${number}-${frame.id}` }));
  });
}

function through(frame: Frame, layout: Layout) {
  if (frame.id === "mistakes" && layout === PHONE) {
    return PLATES.examNotebook.laptop.through;
  }

  if (frame.id === "map") {
    return layout === WIDE ? "[data-slot=detail-layout]" : "[data-slot=detail-hero]";
  }
}

function screenWidth(frame: Frame, layout: Layout) {
  if (frame.id === "map" && layout === PHONE) {
    return PHONE_MAP_WIDTH;
  }

  // The score's subject breakdown moves into a separate aside at 1024px.
  return frame.id === "exams" && layout === WIDE ? SCORE_WIDTH : layout.width;
}

async function productPicture({
  browser,
  frame,
  layout,
  locale,
}: {
  browser: Browser;
  frame: Frame;
  layout: Layout;
  locale: string;
}) {
  const { screen } = PLATES[frame.plate];
  const { scale } = layout;
  const width = screenWidth(frame, layout);

  const options = {
    base,
    browser,
    locale,
    scale,
    screen,
    size: { width },
    theme: "light" as const,
  };

  if (frame.id === "lesson" || frame.id === "speaking") {
    const { context, page } = await openScreen(options);
    await page.setViewportSize({ height: layout[frame.id], width });

    if (frame.id === "lesson") {
      await page.getByRole("radio").first().click();
    }

    const picture = await page.screenshot({ animations: "disabled" });
    await context.close();
    return picture;
  }

  const { image } = await captureScreen({ ...options, through: through(frame, layout) });
  return image;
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

async function fitScene(scene: HTMLElement, url: string) {
  const plate = scene.querySelector<HTMLElement>(".st-plate");

  if (!plate) {
    throw new Error("Missing plate");
  }

  const image = new Image();
  image.src = url;
  await image.decode();
  plate.replaceChildren(image);

  const map = scene.querySelector<HTMLImageElement>(".st-map img");

  if (map) {
    map.loading = "eager";
    await map.decode();

    scene.style.setProperty(
      "--map-width",
      `${Number(map.getAttribute("width")) / devicePixelRatio}px`,
    );
  }

  const available = scene.clientHeight;

  const maxHeight =
    plate.clientHeight - 2 * Number(getComputedStyle(plate).paddingTop.replace("px", ""));

  if (image.clientHeight > maxHeight) {
    const width = (maxHeight * image.naturalWidth) / image.naturalHeight;
    plate.style.width = `${width + plate.offsetWidth - image.clientWidth}px`;
    plate.style.alignSelf = "center";
  }

  if (Math.round(image.getBoundingClientRect().width * devicePixelRatio) > image.naturalWidth) {
    throw new Error("Screen would be upscaled");
  }

  if (scene.scrollHeight > available + 1 || scene.getBoundingClientRect().bottom > innerHeight) {
    throw new Error(`Screen would be cut off: ${scene.scrollHeight} / ${available}`);
  }
}

async function compose(page: Page, job: Job, device: Device, picture: Buffer | null) {
  const id = job.frame?.id ?? "feature";
  const tablet = device.id === "tablet-7" || device.id === "tablet-10";
  const frame = page.locator(`[data-frame="${id}"]`);

  await frame.evaluate(async (element, hideTitle) => {
    element.toggleAttribute("data-tablet", hideTitle);
    element.toggleAttribute("data-selected", true);
    await document.fonts.ready;
  }, tablet);

  if (!tablet) {
    await frame.locator(".st-display").evaluate(fitTitle, id);
  }

  if (picture) {
    await frame
      .locator(".st-scene")
      .evaluate(fitScene, `data:image/png;base64,${picture.toString("base64")}`);
  }
}

async function render(browser: Browser, job: Job, device: Device, picture: Buffer | null) {
  const { locale, name } = job;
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

  await compose(page, job, device, picture);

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

async function capture(browser: Browser, job: Job) {
  const { devices, frame, locale } = job;
  const layout = devices[0]?.layout;
  const picture = frame && layout ? await productPicture({ browser, frame, layout, locale }) : null;
  await Promise.all(devices.map((device) => render(browser, job, device, picture)));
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
