/* oxlint-disable no-magic-numbers -- Store canvas dimensions, crop coordinates and gesture timings. */
/* oxlint-disable no-await-in-loop -- Each page runs one capture or interaction at a time. */
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { type Browser, type Page } from "@playwright/test";
import { openScreen } from "../still-capture.mts";
import { SCALE, captureLayouts, findMoment } from "./capture-layouts.mts";

const examples = {
  duel: "duel",
  feedback: "call-feedback",
  intro: "call",
  reply: "lesson-dialogue",
  review: "mock-review",
  win: "duel-won",
} as const;
export async function pick(page: Page, text: string) {
  await page
    .getByText(new RegExp(`^${text}$`, "iu"))
    .first()
    .click({ timeout: 5000 });
}
/** The answers from their score bar down: every row, or the one that's open. */
async function answers(page: Page, last: string) {
  const [list, end] = await Promise.all([
    page.locator("[data-slot=mock-review]").boundingBox(),
    page.locator(last).last().boundingBox(),
  ]);

  if (!list || !end) {
    throw new Error("Missing mock answers");
  }

  const y = Math.floor(list.y) - 16;
  return { height: Math.ceil(end.y + end.height) + 12 - y, width: 360, x: 0, y };
}

/** The part of a phone's screen its picture shows, for the ones that don't show it whole. */
async function phoneClip(page: Page, name: string) {
  if (name === "review") {
    return answers(page, "[data-slot=mock-review-entry]:visible");
  }

  if (name !== "win") {
    return null;
  }

  const moment = await findMoment(page);

  if (!moment) {
    throw new Error("Missing the won fight");
  }

  return { ...moment, width: 360, x: 0 };
}

export async function captureDemos({
  base,
  browser,
  locale,
  out,
  layouts,
}: {
  base: string;
  browser: Browser;
  locale: string;
  out: string;
  layouts: boolean;
}) {
  await mkdir(out, { recursive: true });

  for (const [name, screen] of Object.entries(examples)) {
    const { context, page, screenshot } = await openScreen({
      base,
      browser,
      locale,
      scale: SCALE,
      screen,
      size: { width: 360 },
      theme: "light",
    });

    try {
      if (name === "intro" || name === "reply") {
        await page.setViewportSize({ height: name === "intro" ? 492 : 646, width: 360 });
      }

      if (name === "reply") {
        for (const word of locale === "en" ? ["al", "Museo", "de"] : ["to", "the", "Natural"]) {
          await pick(page, word);
        }
      }

      if (name === "duel") {
        await page.getByRole("radio").first().click({ timeout: 5000 });
      }

      await page.mouse.move(0, 0);
      await page.evaluate(() => document.fonts.ready);

      const clip = await phoneClip(page, name);

      await screenshot({
        clip: clip ?? undefined,
        path: join(out, `${clip ? "phone." : ""}${name}.png`),
      });

      if (layouts) {
        await captureLayouts(page, out, name);
      }

      if (name === "review") {
        await page.setViewportSize({ height: 844, width: 360 });

        await page
          .locator("[data-slot=mock-review-entry] [data-slot=collapsible-trigger]:visible")
          .first()
          .click();

        await page.mouse.move(0, 0);
        await page.waitForTimeout(250);

        const solution = await answers(
          page,
          "[data-slot=mock-review-entry]:visible:has([aria-expanded=true])",
        );

        await screenshot({ clip: solution, path: join(out, "phone.solution.png") });

        if (layouts) {
          await captureLayouts(page, out, "solution");
        }
      }
    } finally {
      await context.close();
    }
  }
}
