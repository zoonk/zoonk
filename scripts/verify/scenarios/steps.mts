import { type Page, expect } from "@playwright/test";
import { scenarioField } from "./evidence.mts";
import { type Step } from "./shape.mts";

export const STEP_TIMEOUT_MS = 15_000;

async function followStory({ page, title }: { page: Page; title: string }) {
  const heading = page.getByRole("heading", { level: 1 }).filter({ visible: true }).first();
  const target = page.getByRole("heading", { exact: true, level: 1, name: title });
  const onward = page.getByRole("button", { name: /^(?:Continue|Not now)$/u });

  await expect(async () => {
    if (await target.isVisible()) {
      return;
    }

    const before = await heading.textContent({ timeout: 1000 });
    await onward.click({ timeout: 1000 });
    await expect(heading).not.toHaveText(before ?? "", { timeout: 5000 });
    await expect(target).toBeVisible({ timeout: 1 });
  }).toPass({ intervals: [0], timeout: STEP_TIMEOUT_MS });
}

async function take(page: Page, step: Step) {
  if ("click" in step) {
    // A tab says how many it holds after its name, so its name ends in that count.
    const tab = new RegExp(`^${RegExp.escape(step.click)} \\d+$`, "u");

    const named = page
      .getByRole("button", { exact: true, name: step.click })
      .or(page.getByRole("link", { exact: true, name: step.click }))
      .or(page.getByRole("link", { name: tab }));

    await named
      .or(page.getByText(step.click, { exact: true }))
      .filter({ visible: true })
      .first()
      .click({ timeout: STEP_TIMEOUT_MS });
  } else if ("wait" in step) {
    await page
      .getByText(step.wait, { exact: true })
      .filter({ visible: true })
      .first()
      .waitFor({ timeout: STEP_TIMEOUT_MS });
  } else if ("pause" in step) {
    await page.waitForTimeout(step.pause);
  } else if ("press" in step) {
    await page.keyboard.press(step.press);
  } else if ("storyTo" in step) {
    await followStory({ page, title: step.storyTo });
  } else if ("fill" in step) {
    await scenarioField(page, step.fill.field).filter({ visible: true }).fill(step.fill.value);
  } else {
    // A full-screen task (the lesson player) scrolls inside its own element, not the document.
    await page.evaluate(() => {
      const scrollers = [...document.querySelectorAll("*")].filter((element) =>
        ["auto", "scroll"].includes(getComputedStyle(element).overflowY),
      );

      for (const element of [document.documentElement, ...scrollers]) {
        element.scrollTop = element.scrollHeight;
      }
    });
  }
}

export async function takeSteps({ page, steps }: { page: Page; steps: readonly Step[] }) {
  for (const step of steps) {
    try {
      // oxlint-disable-next-line no-await-in-loop -- Each step acts on the page the step before it left.
      await take(page, step);
    } catch (error) {
      return { error, step };
    }
  }

  return null;
}
