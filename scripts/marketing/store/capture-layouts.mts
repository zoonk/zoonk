/* oxlint-disable no-await-in-loop -- Reflow one live interaction at each width. */
/* oxlint-disable no-magic-numbers -- Working areas in points, before the store artwork scales them. */
import { join } from "node:path";
import { type Page } from "@playwright/test";

const spreads = new Set(["earth", "lesson", "exam", "retry", "work", "mock", "duel"]);
const covers = new Set(["intro", "call", "reply", "solution"]);

// The open Duo keeps the task on one side of the hinge and the controls on the other.
// The tablet mock already has its own answer sheet at desktop width.
const facing = `
[data-slot=lesson-screen] > :is([data-slot=activity-step],[data-slot=player-choice-scene]),
[data-slot=checkpoint-question] {
  max-width: none;
  display:grid;
  grid-template-columns: repeat(2,minmax(0,1fr));
  column-gap: 64px;
  align-content:start;
  align-items:start;
}
.question-pages {display:contents}
.question-reading, .question-turn {display:flex; flex-direction:column; min-width:0}
[data-slot=activity-step] > :has([data-slot=lesson-picture]),
[data-slot=activity-step] > [data-slot=lesson-picture] {grid-column:1}
[data-slot=activity-step] > :is([data-slot=activity-canvas],:has([data-slot=activity-canvas])) {grid-column:2;grid-row:1 / span 2}
[data-slot=task-body]:has([data-slot=checkpoint-question]) {max-width:none}
[data-slot=bottom-bar] {width:48%;margin-left:auto;left:auto;right:0}
`;

function frame(name: string, spread: boolean) {
  const width = spread ? 960 : 720;

  switch (name) {
    case "duel":
      return { height: 480, width };
    case "win":
      return { height: 610, width };
    case "mock":
      return spread ? { height: 565, width: 1120 } : { height: 600, width };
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

async function fit(page: Page, name: string, width: number) {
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
    await page.setViewportSize({ height: crop.height, width });
    await page.waitForTimeout(200);
  }

  return crop ? { height: crop.height, width, x: 0, y: crop.y } : undefined;
}

export async function captureLayouts(page: Page, out: string, key: string) {
  const name = key.split(".")[0] ?? key;
  const variants = ["tablet"];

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

    if (spread && name !== "mock") {
      await page.addStyleTag({ content: facing });
    }

    await page.waitForTimeout(320);
    const clip = await fit(page, name, width);
    await page.screenshot({ clip, path: join(out, `${variant}.${key}.png`) });
  }
}
