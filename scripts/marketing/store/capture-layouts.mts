/* oxlint-disable no-await-in-loop -- Reflow one live interaction at each width. */
/* oxlint-disable no-magic-numbers -- Working areas in points, before the store artwork scales them. */
import { join } from "node:path";
import { type Page } from "@playwright/test";

const spreads = new Set(["earth", "balance", "exam", "retry"]);

export function spreadOnly(key: string) {
  return key === "duelWide" || key === "timed" || key.startsWith("query.");
}

const covers = new Set(["intro", "call", "reply", "solution"]);

function frame(name: string, spread: boolean) {
  if (spread) {
    return { height: 680, width: 1000 };
  }

  const width = 720;

  switch (name) {
    case "duel":
      return { height: 524, width: 500 };
    case "win":
      return { height: 610, width };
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

    if (stage && action && scene !== "reply") {
      return { height: Math.ceil(stage.bottom + action.height) + 10, resize: true, y: 0 };
    }

    return null;
  }, name);

  if (crop?.resize) {
    const height = spread ? crop.height : Math.max(crop.height, width + 1);
    await page.setViewportSize({ height, width });
    crop.height = height;
    await page.waitForTimeout(200);
  }

  return crop ? { height: crop.height, width, x: 0, y: crop.y } : undefined;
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
    const clip = await fit(page, name, width, spread);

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
    await page.screenshot({ clip, path: join(out, `${variant}.${file}.png`) });
  }
}
