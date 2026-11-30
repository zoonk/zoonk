import { type Page } from "@playwright/test";
import { scenarioField } from "./evidence.mts";
import { type Step } from "./shape.mts";

export const STEP_TIMEOUT_MS = 15_000;

async function take(page: Page, step: Step) {
  if ("click" in step) {
    const named = page
      .getByRole("button", { exact: true, name: step.click })
      .or(page.getByRole("link", { exact: true, name: step.click }));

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
