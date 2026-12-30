/* oxlint-disable no-await-in-loop -- Reflow one live interaction at each width. */
/* oxlint-disable no-magic-numbers -- Working areas in points, before the store artwork scales them. */
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { type Page } from "@playwright/test";
import sharp from "sharp";

export const SCALE = 4;

const spreads = new Set(["earth", "balance", "exam", "retry"]);

export function spreadOnly(key: string) {
  return key === "duelWide" || key === "timed" || key.startsWith("query.");
}

const MOMENTS = [
  { from: "trickster-art", to: "stage-readouts" },
  { from: "buddy", to: "stage-label" },
  { from: "stage-heading", to: "cover-actions" },
] as const;

/** Where a won fight, a finished stage or the next lesson starts and ends, in any language. */
export async function findMoment(page: Page) {
  return page.evaluate((moments) => {
    const box = (slot: string) =>
      document.querySelector(`[data-slot="${slot}"]`)?.getBoundingClientRect();

    for (const { from, to } of moments) {
      const [start, end] = [box(from), box(to)];

      if (start && end) {
        const y = Math.max(0, Math.floor(start.top) - 20);
        return { height: Math.ceil(end.bottom) + 20 - y, y };
      }
    }

    return null;
  }, MOMENTS);
}

const covers = new Set(["intro", "call", "reply", "solution"]);

function frame(name: string, spread: boolean) {
  if (spread) {
    return { height: 680, width: 1000 };
  }

  const width = 720;

  switch (name) {
    case "stage":
    case "next":
    case "win":
      return { height: 900, width: 500 };
    case "duel":
      return { height: 524, width: 500 };
    case "mock":
      return { height: 756, width };
    case "result":
      return { height: 124, width: 640 };
    case "review":
      return { height: 420, width };
    case "solution":
      return { height: 680, width };
    case "feedback":
      return { height: 498, width };
    case "reply":
      return { height: 610, width };
    case "call":
      return { height: 570, width };
    case "intro":
      return { height: 458, width };
    case "tutor":
      return { height: 510, width: 640 };
    default:
      return { height: 1100, width };
  }
}

async function fit(page: Page, name: string, width: number, spread: boolean) {
  const crop = await page.evaluate((scene) => {
    const root = document.body;

    const box = (slot: string) =>
      root.querySelector(`[data-slot="${slot}"]`)?.getBoundingClientRect();

    const goal = box("goal-field");
    const plan = box("first-set");
    const action = box("bottom-bar");
    const stage = box("lesson-stage");
    const mock = scene === "mock" ? box("mock-question") : undefined;
    const message = box("message");
    const input = box("input-group");
    const review = box("mock-review");

    if (goal) {
      return { height: Math.ceil(goal.bottom) + 16, y: 0 };
    }

    if (plan) {
      return { height: Math.ceil(plan.bottom) + 20, y: 0 };
    }

    if (scene === "tutor" && message && input) {
      return {
        height: Math.ceil(input.bottom - message.top) + 32,
        y: Math.floor(message.top) - 16,
      };
    }

    if (review) {
      return { height: Math.ceil(review.height) + 24, y: Math.floor(review.top) - 8 };
    }

    const end = stage?.bottom ?? (mock && mock.bottom + 32);

    if (end && action && scene !== "reply") {
      return {
        foot: Math.ceil(action.height),
        height: Math.ceil(end + action.height) + 10,
        resize: true,
        y: 0,
      };
    }

    return null;
  }, name);

  if (crop?.resize) {
    const height = spread ? crop.height : Math.max(crop.height, width + 1);
    await page.setViewportSize({ height, width });
    await page.waitForTimeout(200);

    return {
      blank: { height: height - crop.height, y: crop.height - crop.foot },
      clip: { height, width, x: 0, y: 0 },
    };
  }

  const moment = await findMoment(page);

  if (moment) {
    return { blank: null, clip: { ...moment, width, x: 0 } };
  }

  return { blank: null, clip: crop ? { height: crop.height, width, x: 0, y: crop.y } : undefined };
}

/** Takes out the empty rows above the action bar, which the page needs to stay portrait and single column. */
async function closeGap(image: Buffer, blank: { height: number; y: number } | null) {
  if (!blank || blank.height === 0) {
    return image;
  }

  const { height, width } = await sharp(image).metadata();
  const top = blank.y * SCALE;
  const below = top + blank.height * SCALE;

  const [body, bar] = await Promise.all([
    sharp(image).extract({ height: top, left: 0, top: 0, width }).toBuffer(),
    sharp(image)
      .extract({ height: height - below, left: 0, top: below, width })
      .toBuffer(),
  ]);

  return sharp({
    create: { background: "white", channels: 3, height: height - below + top, width },
  })
    .composite([
      { input: body, left: 0, top: 0 },
      { input: bar, left: 0, top },
    ])
    .png()
    .toBuffer();
}

export async function captureLayouts(page: Page, out: string, key: string) {
  const name = key.split(".")[0] ?? key;
  const variants = spreadOnly(key) ? ["spread"] : ["tablet"];

  if (spreads.has(name)) {
    variants.push("spread");
  }

  if (covers.has(name)) {
    variants.push("cover");
  }

  for (const variant of variants) {
    const spread = variant === "spread";
    const size = frame(name, spread);
    const width = variant === "cover" ? 466 : size.width;
    await page.setViewportSize({ ...size, width });

    await page.waitForTimeout(320);
    const { blank, clip } = await fit(page, name, width, spread);

    if (spread) {
      const [reading, turn] = await Promise.all([
        page.locator(".question-reading").first().boundingBox(),
        page.locator(".question-turn").first().boundingBox(),
      ]);

      if (!reading || !turn || reading.x + reading.width > turn.x) {
        throw new Error(`Expected two visible pages for ${key}`);
      }
    }

    const file = key.replace(/^timed$/u, "mock").replace(/^duelWide$/u, "duel");
    const image = await closeGap(await page.screenshot({ clip }), blank);
    await writeFile(join(out, `${variant}.${file}.png`), image);
  }
}
