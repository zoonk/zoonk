import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { atViewport } from "../_test-utils/browser-viewport";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { languageStep } from "../preview/preview-steps";

const PHONE = { height: 844, width: 390 };

const bank = () => page.getByRole("group", { name: "Word bank" });
const check = () => page.getByRole("button", { name: /^Check/u });

function bankTop(): number {
  return bank().element().getBoundingClientRect().top;
}

function barTop(): number {
  return document.querySelector("[data-slot='bottom-bar']")?.getBoundingClientRect().top ?? 0;
}

/** The answer grows into the room between it and the bank, so that room is above the bank, not under it. */
function roomUnderBank(): number {
  return barTop() - bank().element().getBoundingClientRect().bottom;
}

function roomAboveBank(): number {
  const answer = page.getByRole("group", { name: "Your answer" }).element();
  return bankTop() - answer.getBoundingClientRect().bottom;
}

describe("a word bank on a phone", () => {
  it("waits right above the bar, holds still as words go in and rises with the bar's verdict", async () => {
    await atViewport(PHONE, async () => {
      renderLessonPlayer({
        lesson: buildLesson([languageStep("reading")], { language: "pt", targetLanguage: "en" }),
      });

      await expect.element(bank()).toBeVisible();
      expect(roomAboveBank()).toBeGreaterThan(roomUnderBank());

      const top = bankTop();
      const room = roomUnderBank();

      for (const word of ["How", "much", "is", "the", "rent?", "many", "are"]) {
        // oxlint-disable-next-line no-await-in-loop -- The words go in one at a time, in order.
        await bank().getByRole("button", { exact: true, name: word }).click();

        expect(bankTop()).toBe(top);
      }

      const verdict = page.getByRole("region", { name: "Answer feedback" });

      await check().click();

      await expect.element(verdict.getByText("Not quite")).toBeVisible();
      await expect.poll(roomUnderBank).toBe(room);
      await expect.element(bank()).toBeInViewport();

      await page.getByRole("button", { name: /^Try again/u }).click();

      await expect.element(verdict).not.toBeInTheDocument();
      await expect.poll(bankTop).toBe(top);

      await page.getByRole("button", { name: "Position 7: are. Tap to remove." }).click();
      await page.getByRole("button", { name: "Position 6: many. Tap to remove." }).click();

      expect(bankTop()).toBe(top);

      await check().click();

      await expect.element(verdict.getByText("Correct!")).toBeVisible();
      await expect.poll(roomUnderBank).toBe(room);
    });
  });
});
