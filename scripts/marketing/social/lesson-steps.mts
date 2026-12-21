/* oxlint-disable no-await-in-loop -- A learner's taps, one after another on one live screen. */
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { type Browser, type Page } from "@playwright/test";
import { pick } from "../store/capture-demos.mts";
import { type Lang, frame, openPhone } from "./pieces.mts";

const SETTLE_MS = 450;
const VERDICT_MS = 1200;

/**
 * What the clip's learner types and answers: the goal the app suggests in each language, and a
 * lesson from that goal's own plan.
 */
export const STORY = {
  en: {
    answers: ["al", "Museo", "de", "Antropología", "por", "favor"],
    goal: "speak Spanish",
    lesson: { height: 646, show: "[data-slot=reply-partner],[data-slot=word-answer]" },
    plan: "languagePlan",
    view: "lesson-dialogue",
  },
  pt: {
    answers: ["25%"],
    goal: "estudar para o Enem",
    lesson: { height: 726, show: "[data-slot=question-title],[data-slot=answer-option]" },
    plan: "pt-BR",
    view: "exam-question",
  },
} as const satisfies Record<
  Lang,
  {
    answers: readonly string[];
    goal: string;
    lesson: { height: number; show: string };
    plan: string;
    view: string;
  }
>;

type Where = { base: string; browser: Browser; lang: Lang; out: string };

async function captureGoal({ out, ...where }: Where) {
  const { goal, plan } = STORY[where.lang];
  const { page, screenshot } = await openPhone({ ...where, view: `store#goal.${plan}` });
  const box = page.locator("[data-slot=goal-field] textarea").first();
  // The empty box suggests goals over two lines, more than the clip's one-line crop holds.
  await page.addStyleTag({ content: "[data-slot=goal-example]{visibility:hidden}" });
  await box.fill(goal);
  const clip = await frame(page, { show: "[data-slot=goal-field]" });

  for (let typed = 0; typed <= goal.length; typed += 1) {
    await box.fill(goal.slice(0, typed));
    await screenshot({ clip, path: join(out, `goal-${typed}.png`) });
  }

  await page.close();
}

async function capturePlan({ out, ...where }: Where) {
  const { plan } = STORY[where.lang];
  const { page, screenshot } = await openPhone({ ...where, view: `store#ready.${plan}` });
  const clip = await frame(page, { pad: 16, show: "[data-slot=stops-line],[data-slot=first-set]" });
  await screenshot({ clip, path: join(out, "plan.png") });
  await page.close();
}

async function check(page: Page) {
  await page.locator("[data-slot=question-main-action]:visible").first().click();
  await page.waitForTimeout(VERDICT_MS);
}

async function captureLesson({ out, ...where }: Where) {
  const { answers, lesson, view } = STORY[where.lang];
  const { page, screenshot } = await openPhone({ ...where, height: lesson.height, view });

  // The answer grows as the learner builds it, so the frame is measured with all of it in place.
  for (const answer of answers) {
    await pick(page, answer);
  }

  await page.waitForTimeout(SETTLE_MS);
  const clip = await frame(page, { pad: 16, show: lesson.show });
  await page.reload();
  await page.locator(lesson.show).first().waitFor();
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await page.waitForTimeout(VERDICT_MS);
  await screenshot({ clip, path: join(out, "lesson-0.png") });

  for (const [index, answer] of answers.entries()) {
    await pick(page, answer);
    await page.waitForTimeout(SETTLE_MS);
    await screenshot({ clip, path: join(out, `lesson-${index + 1}.png`) });
  }

  await check(page);
  await screenshot({ clip, path: join(out, `lesson-${answers.length + 1}.png`) });

  await screenshot({
    clip: await frame(page, {
      pad: 12,
      show: "[data-slot=verdict-reason],[data-slot=verdict-bar]",
    }),
    path: join(out, "verdict.png"),
  });

  await page.close();
}

/** Every state the clip shows, taken while the real screens are typed in and answered. */
export async function captureSteps(where: Where) {
  await mkdir(where.out, { recursive: true });
  await Promise.all([captureGoal(where), captureLesson(where), capturePlan(where)]);
}
