import { type TrackEvent } from "@zoonk/core/analytics/events";
import { describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { expectCount } from "../_test-utils/activity-player";
import { atViewport } from "../_test-utils/browser-viewport";
import { buildAdapters, renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { type LessonPlayerAdapters } from "../lesson/lesson-player-types";
import { buildLesson } from "../preview/preview-lesson";
import { languageStep, teachingStep } from "../preview/preview-steps";

const PHONE = { height: 844, width: 390 };
const RIGHT_OPTION = "Where the electron is most likely to be found";
const WRONG_OPTION = "The electron's exact path";
const WRITTEN = "The cloud maps where it's most likely to be.";
const SAMPLE = `Because we can't pin down where the electron is. ${WRITTEN}`;
const WHY = "You named the effect but not what causes it.";

const SHORT = { height: 320, width: 568 };
const NARROW_SHORT = { height: 480, width: 320 };

function verdict() {
  return page.getByRole("region", { name: "Answer feedback" });
}

function pixels(length: string) {
  return Number(length.replace("px", ""));
}

function mainAction(name: RegExp) {
  return page.getByRole("button", { name });
}

/** A written answer that states one key point of two: enough for the bar's count and for Explain. */
function partRightCheck(): LessonPlayerAdapters["checkStep"] {
  return () =>
    Promise.resolve({
      result: {
        checked: true,
        correctAnswer: SAMPLE,
        corrections: [],
        expected: null,
        feedback: WHY,
        isCorrect: false,
        keyPoints: [
          { met: false, text: "We can't know the electron's exact position or path" },
          { met: true, text: "The cloud shows where it's likely to be found" },
        ],
        savedMistake: true,
        score: 0.5,
        spelling: null,
      },
      status: "checked",
    });
}

async function missWritten(props: Partial<Parameters<typeof renderLessonPlayer>[0]> = {}) {
  const lesson = buildLesson([teachingStep("typedAnswer"), teachingStep("summary")]);

  const view = renderLessonPlayer({
    adapters: buildAdapters(lesson, { checkStep: partRightCheck() }),
    lesson,
    ...props,
  });

  await page
    .getByRole("textbox", { name: "In your own words: why is the electron drawn as a cloud?" })
    .fill(WRITTEN);

  await mainAction(/^Check/u).click();

  await expect.element(verdict().getByText("Almost there")).toBeVisible();

  return view;
}

describe("a check's verdict in the bottom bar", () => {
  it("answers a miss with the right option as its heaviest line, one reason and the notebook's mark", async () => {
    const lesson = buildLesson([teachingStep("check"), teachingStep("summary")]);
    renderLessonPlayer({ lesson });

    await page.getByRole("radio", { name: WRONG_OPTION }).click();
    await mainAction(/^Check/u).click();

    await expect.element(verdict().getByRole("heading", { name: "Not quite" })).toBeVisible();
    await expect.element(verdict().getByText(RIGHT_OPTION)).toBeVisible();

    await expect
      .element(verdict().getByText("There is no exact path to show", { exact: false }))
      .toBeVisible();

    const [word, answer, reason] = ["verdict-word", "verdict-answer", "verdict-reason"].map(
      (slot) => getComputedStyle(verdict().element().querySelector(`[data-slot='${slot}']`)!),
    );

    expect(pixels(word!.fontSize)).toBeLessThanOrEqual(pixels(reason!.fontSize));
    expect(pixels(reason!.fontSize)).toBeLessThan(pixels(answer!.fontSize));
    expect(Number(word!.fontWeight)).toBeLessThan(Number(answer!.fontWeight));

    await expect.element(verdict().getByText("Saved to your mistakes")).toBeInTheDocument();

    await expect
      .element(verdict().getByText("This question comes back at the end of the lesson"))
      .toBeInTheDocument();

    await expectCount(page.getByRole("radio"), 3);

    await expect
      .element(verdict().getByRole("button", { name: "Explain" }))
      .not.toBeInTheDocument();
  });

  it("holds a built sentence's first miss behind Try again, then shows where the second went wrong", async () => {
    const lesson = buildLesson([languageStep("fillBlank"), teachingStep("summary")], {
      language: "pt",
      targetLanguage: "en",
    });

    renderLessonPlayer({ lesson });

    const bank = page.getByRole("group", { name: "Word bank" });
    await bank.getByRole("button", { name: /^orbit$/iu }).click();
    await mainAction(/^Check/u).click();

    await expect.element(verdict().getByText("Not quite")).toBeVisible();
    expect(verdict().element().querySelector("[data-slot='verdict-answer']")).toBeNull();
    await expect.element(verdict().getByText("cloud")).not.toBeInTheDocument();

    await mainAction(/^Try again/u).click();

    await expect.element(verdict()).not.toBeInTheDocument();

    await mainAction(/^Check/u).click();

    await expect.element(verdict().getByText("Not quite")).toBeVisible();
    await expect.element(verdict().getByRole("deletion")).toMatchTextContent(/^orbit$/u);
    await expect.element(verdict().getByRole("insertion")).toMatchTextContent(/^cloud$/u);
    await expect.element(mainAction(/^Continue/u)).toBeVisible();
  });

  it("counts what a written answer got right and opens the rest in Explain, on a phone as a sheet", async () => {
    const track = vi.fn<TrackEvent>();

    await atViewport(PHONE, async () => {
      await missWritten({ track });

      await expect.element(verdict().getByText("1 of 2")).toBeVisible();

      await expect
        .element(verdict().getByRole("insertion").first())
        .toMatchTextContent(/Because we/u);

      await expect.element(verdict().getByText(WHY)).toBeVisible();

      const row = verdict().getByRole("button", { name: "Explain" });
      await row.click();

      const sheet = page.getByRole("dialog", { name: "Explain" });

      await expect.element(sheet.getByText("1 of 2 key points")).toBeVisible();
      await expect.element(sheet.getByRole("button", { name: /^Continue/u })).toBeVisible();

      const explained = track.mock.calls
        .map(([event]) => event)
        .filter((event) => event.name === "Answer Explained");

      expect(explained).toStrictEqual([
        {
          name: "Answer Explained",
          properties: expect.objectContaining({ step_kind: "typedAnswer", verdict: "almost" }),
        },
      ]);

      await sheet.getByRole("button", { name: "Previous screen" }).click();

      await expect.element(sheet).not.toBeInTheDocument();
      await expect.element(row).toHaveFocus();

      await row.click();

      await page
        .getByRole("dialog", { name: "Explain" })
        .getByRole("button", { name: /^Continue/u })
        .click();

      await expect.element(page.getByRole("heading", { name: "Summary" })).toBeVisible();
    });
  });

  it("opens Explain beside the lesson on a wide screen, where Escape closes it and leaves the lesson open", async () => {
    const { onExit } = await missWritten();

    const row = verdict().getByRole("button", { name: "Explain" });
    await row.click();

    const panel = page.getByRole("region", { name: "Explain" });

    await expect.element(panel.getByText("1 of 2 key points")).toBeVisible();
    await expect.element(verdict().getByText("Almost there")).toBeVisible();

    await userEvent.keyboard("{Escape}");

    await expect.element(panel).not.toBeInTheDocument();
    await expect.element(row).toHaveFocus();
    expect(onExit).not.toHaveBeenCalled();
  });

  it("lets Escape leave the lesson once Enter has moved on from an open Explain", async () => {
    const { onExit } = await missWritten();

    await verdict().getByRole("button", { name: "Explain" }).click();

    await expect.element(page.getByRole("region", { name: "Explain" })).toBeVisible();

    await userEvent.keyboard("{Enter}");

    await expect.element(page.getByRole("heading", { name: "Summary" })).toBeVisible();
    await expect.element(page.getByRole("region", { name: "Explain" })).not.toBeInTheDocument();

    await userEvent.keyboard("{Escape}");

    await expect.poll(() => onExit).toHaveBeenCalledOnce();
  });

  it("keeps keyboard focus on the main action through a check, with Explain the next stop", async () => {
    const lesson = buildLesson([teachingStep("typedAnswer"), teachingStep("summary")]);

    renderLessonPlayer({
      adapters: buildAdapters(lesson, { checkStep: partRightCheck() }),
      lesson,
    });

    await page
      .getByRole("textbox", { name: "In your own words: why is the electron drawn as a cloud?" })
      .fill(WRITTEN);

    const check = mainAction(/^Check/u).element();
    check.focus();
    await userEvent.keyboard("{Enter}");

    await expect.element(verdict().getByText("Almost there")).toBeVisible();
    await expect.element(mainAction(/^Continue/u)).toHaveFocus();

    await userEvent.keyboard("{Tab}");

    await expect.element(verdict().getByRole("button", { name: "Explain" })).toHaveFocus();
  });

  it("says Again over a missed question when it comes back at the lesson's end", async () => {
    const lesson = buildLesson([teachingStep("check"), teachingStep("summary")]);
    renderLessonPlayer({ lesson });

    await page.getByRole("radio", { name: WRONG_OPTION }).click();
    await mainAction(/^Check/u).click();

    await expect.element(verdict().getByText("Not quite")).toBeVisible();
    await expect.element(page.getByText("Again", { exact: true })).not.toBeInTheDocument();

    await mainAction(/^Continue/u).click();
    await mainAction(/^Continue/u).click();

    await expect.element(page.getByText("Again", { exact: true })).toBeVisible();
    await expect.element(page.getByRole("radio", { name: WRONG_OPTION })).not.toBeChecked();
  });

  it("keeps the verdict, the answer, its only reason and the main action in view on a screen 320px high", async () => {
    await atViewport(SHORT, async () => {
      const lesson = buildLesson([teachingStep("check"), teachingStep("summary")]);
      renderLessonPlayer({ lesson });

      await page.getByRole("radio", { name: WRONG_OPTION }).click();
      await mainAction(/^Check/u).click();

      await expect.element(verdict().getByText("Not quite")).toBeInViewport();
      await expect.element(verdict().getByText(RIGHT_OPTION)).toBeInViewport();
      await expect.element(mainAction(/^Continue/u)).toBeInViewport();

      await expect
        .element(verdict().getByText("There is no exact path to show", { exact: false }))
        .toBeInViewport();

      const bar = document.querySelector("[data-slot='bottom-bar']")?.getBoundingClientRect();

      const picked = page
        .getByRole("radio", { name: WRONG_OPTION })
        .element()
        .getBoundingClientRect();

      expect(picked.bottom).toBeLessThanOrEqual((bar?.top ?? 0) + 1);
    });
  });

  it("leaves the reason to Explain on a short screen only when Explain is there to hold it", async () => {
    await atViewport(SHORT, async () => {
      await missWritten();

      await expect.element(verdict().getByText(WHY)).not.toBeVisible();
      await expect.element(verdict().getByRole("button", { name: "Explain" })).toBeInViewport();
      await expect.element(mainAction(/^Continue/u)).toBeInViewport();
    });
  });

  it("shows a built sentence's fix whole on a short screen at the largest text size", async () => {
    document.documentElement.style.fontSize = "200%";

    try {
      await atViewport(NARROW_SHORT, async () => {
        const lesson = buildLesson([languageStep("fillBlank"), teachingStep("summary")], {
          language: "pt",
          targetLanguage: "en",
        });

        renderLessonPlayer({ lesson });

        await page
          .getByRole("group", { name: "Word bank" })
          .getByRole("button", { name: /^orbit$/iu })
          .click();

        await mainAction(/^Check/u).click();
        await mainAction(/^Try again/u).click();
        await mainAction(/^Check/u).click();

        const fix = verdict().getByRole("insertion");

        await expect.element(fix).toMatchTextContent(/^cloud$/u);

        const line = verdict().element().querySelector("[data-slot='verdict-answer']");

        expect(line?.scrollHeight).toBeLessThanOrEqual(line?.clientHeight ?? 0);

        fix.element().scrollIntoView({ block: "nearest" });

        await expect.element(fix).toBeInViewport();
        await expect.element(mainAction(/^Continue/u)).toBeInViewport();
      });
    } finally {
      document.documentElement.style.fontSize = "";
    }
  });
});
