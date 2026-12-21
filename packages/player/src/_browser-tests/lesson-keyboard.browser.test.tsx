import { act } from "@testing-library/react";
import { collectMathMarkup } from "@zoonk/learn/rich-text/math-markup";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { afterEach, assert, describe, expect, it, vi } from "vitest";
import { type Locator, page, userEvent } from "vitest/browser";
import {
  expectCount,
  expectVerdict,
  focusOn,
  press,
  pressOnPage,
  valueInput,
} from "../_test-utils/activity-player";
import { atViewport } from "../_test-utils/browser-viewport";
import { tabTo } from "../_test-utils/keyboard";
import {
  acceptedAnswerCheck,
  buildAdapters,
  renderLessonPlayer,
} from "../_test-utils/render-lesson-player";
import {
  type LessonPlayerAdapters,
  type PlayableLanguageStep,
  type PlayableLibraryStep,
} from "../lesson/lesson-player-types";
import { getPreviewEntry, previewLesson } from "../preview/preview-catalog";
import { buildLesson } from "../preview/preview-lesson";
import {
  activityStep,
  explanationStep,
  languageStep,
  spokenAnswerStep,
  teachingStep,
} from "../preview/preview-steps";

const DESKTOP = { height: 900, width: 1280 };
const TABLET_WITH_KEYBOARD = { height: 1180, width: 820 };
const SHORT_DESKTOP = { height: 450, width: 1440 };
const SMALL_PHONE = { height: 700, width: 320 };
const RIGHT_TYPED = "It shows where the electron is likely to be";
const SUMMARY_IDEA = "Electrons live in clouds.";

/** `drawnMath`: the lesson's formulas arrive drawn, as a lesson from the server does. */
function openLesson({
  drawnMath = false,
  steps,
}: {
  drawnMath?: boolean;
  steps: PlayableLibraryStep[];
}) {
  const lesson = buildLesson(steps, { summary: { ideas: [{ text: SUMMARY_IDEA }], shape: "hub" } });

  return renderLessonPlayer({
    lesson,
    ...(drawnMath ? { mathMarkup: collectMathMarkup(lesson) } : {}),
  });
}

function verdict(text: string) {
  return page.getByRole("status").filter({ hasText: text });
}

function bankTile(word: string) {
  return page
    .getByRole("group", { name: "Word bank" })
    .getByRole("button", { exact: true, name: word });
}

function bankWord(index: number) {
  const word = [
    ...page.getByRole("group", { name: "Word bank" }).element().querySelectorAll("button"),
  ]
    .at(index)
    ?.getAttribute("aria-label");

  if (!word) {
    throw new Error(`The word bank has no word at ${index}`);
  }

  return word;
}

function placedWord(position: number, word: string) {
  return page
    .getByRole("group", { name: "Your answer" })
    .getByRole("button", { exact: true, name: `Position ${position}: ${word}. Remove.` });
}

function pressWithScreenReader(target: Locator) {
  target
    .element()
    .dispatchEvent(
      new PointerEvent("click", { bubbles: true, buttons: 1, detail: 1, pointerType: "mouse" }),
    );
}

async function pressEnterOn(target: Locator) {
  await focusOn(target);
  await press("Enter");
}

async function dismissOptions() {
  await pressEnterOn(page.getByRole("button", { name: "Screen options" }));

  await expect.element(page.getByRole("menu")).toBeVisible();

  await press("Escape");
}

function listeningWithAudio(): PlayableLanguageStep {
  const step = languageStep("listening");
  const { sentence } = step.exercise;

  if (!sentence) {
    throw new Error("The listening step has no sentence");
  }

  return {
    ...step,
    exercise: {
      ...step.exercise,
      sentence: { ...sentence, audioUrl: "https://audio.zoonk.test/sentence.mp3" },
    },
  };
}

function countPlays() {
  const plays = vi.fn();

  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function play(
    this: HTMLMediaElement,
  ) {
    plays();
    setTimeout(() => this.dispatchEvent(new Event("ended")), 0);
    return Promise.resolve();
  });

  return plays;
}

/** A formula becomes a tab stop once it has been measured against its column. */
function formulaStops() {
  return document.querySelectorAll("[data-slot='display-math'] > [tabindex]");
}

describe("lesson by keyboard", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("a menu holds the lesson's keys until dismissed and the story focuses its title", async () => {
    await atViewport(TABLET_WITH_KEYBOARD, async () => {
      openLesson({ steps: [teachingStep("explanation"), teachingStep("check")] });

      await expect.element(page.getByText("A cloud, not a little ball")).toBeVisible();

      await tabTo(page.getByRole("button", { name: "Screen options" }));
      await press("Enter");

      const knowThis = page.getByRole("menuitem", { name: "I already know this" });

      await expect.element(knowThis).toBeVisible();

      await press("End");

      await expect.element(knowThis).toHaveFocus();

      await press("ArrowRight");

      await expect.element(page.getByRole("menu")).toBeVisible();

      await press("Escape");

      await expect.element(page.getByRole("menu")).not.toBeInTheDocument();
      await expect.element(page.getByRole("button", { name: /^Continue/u })).toHaveFocus();
      await expect.element(page.getByText("A cloud, not a little ball")).toBeVisible();

      await press("ArrowRight");

      await expect.element(page.getByText('What does the electron "cloud" show?')).toBeVisible();

      const [first] = page.getByRole("radio").all();
      assert(first, "the question has options");
      await tabTo(first);
      await press("2");

      const picked = page.getByRole("radio", {
        name: "Where the electron is most likely to be found",
      });

      await expect.element(picked).toBeChecked();
      await expect.element(picked).toHaveFocus();

      await press("Enter");

      await expect.element(verdict("Correct!")).toBeVisible();

      await press("Enter");

      await expect.element(page.getByRole("heading", { name: "Lesson map" })).toBeVisible();

      await press("ArrowLeft");

      await expect.element(verdict("Correct!")).toBeVisible();

      await press("Enter");

      await expect.element(page.getByRole("heading", { name: "Lesson map" })).toBeVisible();

      await press("Enter");

      await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();

      await expect
        .element(page.getByRole("button", { name: "Screen options" }))
        .not.toBeInTheDocument();

      await expect.element(page.getByRole("button", { name: "Save" })).not.toBeInTheDocument();
      await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toHaveFocus();

      await tabTo(page.getByRole("link", { name: /^Continue/u }));
    });
  });

  it("a keyboard learner can read the rest of the recap beside a question", async () => {
    await atViewport(SHORT_DESKTOP, async () => {
      openLesson({
        steps: [
          explanationStep({
            text: "The cloud shows where an electron is likely to be. ".repeat(20),
            title: "Electron clouds",
          }),
          teachingStep("check"),
        ],
      });

      await press("Enter");

      const recap = page.getByRole("region", { name: "From the lesson" });
      await tabTo(recap);
      await press("PageDown");

      await expect.poll(() => recap.element().scrollTop).toBeGreaterThan(0);
    });
  });

  it("the lesson end's map in the aside takes the keyboard and scrolls with Page Down", async () => {
    await atViewport(SHORT_DESKTOP, async () => {
      const ideas = Array.from({ length: 10 }, (_, index) => ({
        label: `Idea ${index + 1}`,
        text: `Idea ${index + 1} explains one more part of where an electron is likely to be.`,
      }));

      renderLessonPlayer({
        lesson: buildLesson([teachingStep("check")], { summary: { ideas, shape: "hub" } }),
      });

      await press("2");
      await press("Enter");

      await expect.element(verdict("Correct!")).toBeVisible();

      await press("Enter");
      await press("Enter");

      await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();

      const map = page.getByRole("region", { name: "Lesson map" });
      await tabTo(map);

      expect(map.element().scrollTop).toBe(0);

      await press("PageDown");

      await expect.poll(() => map.element().scrollTop).toBeGreaterThan(0);
    });
  });

  it("a formula wider than its column takes Tab and scrolls with the arrows instead of turning the screen", async () => {
    await atViewport(SMALL_PHONE, async () => {
      const worked = teachingStep("workedExample");

      openLesson({
        drawnMath: true,
        steps: [
          {
            ...worked,
            content: {
              ...worked.content,
              steps: [
                {
                  // Still wider than the column once drawn.
                  math: String.raw`1.200{,}00 + 600{,}00 + 250{,}00 + 75{,}00 + 30{,}00 = 2.155{,}00`,
                  text: "Add the three bills.",
                },
                { math: "a + b = c", text: "A line that fits." },
              ],
            },
          },
          teachingStep("check"),
        ],
      });

      await press("Enter");

      await expect.element(page.getByText("A line that fits.")).toBeVisible();

      // The stop comes from a ResizeObserver, a frame or more after the formula draws.
      await expect.poll(() => formulaStops()).toHaveLength(1);

      // The stop itself, since nothing but the formula's text would name it in a locator.
      const [formula] = formulaStops();

      if (!(formula instanceof HTMLElement)) {
        throw new TypeError("The wide formula has no tab stop");
      }

      await tabTo(formula);

      expect(formula.scrollLeft).toBe(0);

      await press("ArrowRight");

      await expect.poll(() => formula.scrollLeft).toBeGreaterThan(0);
      await expect.element(page.getByText("A line that fits.")).toBeVisible();
    });
  });

  it("a written answer takes the keyboard on arrival, checks and continues with Enter, and Escape stays in the field", async () => {
    await atViewport(DESKTOP, async () => {
      const typedAnswer = teachingStep("typedAnswer");

      const lesson = buildLesson([
        teachingStep("explanation"),
        typedAnswer,
        teachingStep("summary"),
      ]);

      const { onExit } = renderLessonPlayer({
        adapters: buildAdapters(lesson, { checkStep: acceptedAnswerCheck(typedAnswer) }),
        lesson,
      });

      const answer = page.getByRole("textbox", {
        name: "In your own words: why is the electron drawn as a cloud?",
      });

      await press("Enter");

      await expect.element(answer).toHaveFocus();

      await userEvent.keyboard(RIGHT_TYPED);

      await press("Escape");

      await expect.element(answer).toHaveValue(RIGHT_TYPED);
      expect(onExit).not.toHaveBeenCalled();

      await focusOn(answer);
      await press("Enter");

      await expect.element(verdict("Correct!")).toBeVisible();

      await expect.element(page.getByRole("button", { name: /^Continue/u })).toHaveFocus();

      await expect
        .element(page.getByText("Press Enter to check, Shift+Enter for a new line."))
        .not.toBeInTheDocument();

      await press("Enter");

      await expect.element(page.getByRole("heading", { name: "Summary" })).toBeVisible();
    });
  });

  it("Enter a phone keyboard sends while still composing a word checks the answer, and Shift+Enter starts a new line", async () => {
    await atViewport(DESKTOP, async () => {
      const typedAnswer = teachingStep("typedAnswer");
      const lesson = buildLesson([typedAnswer, teachingStep("summary")]);

      renderLessonPlayer({
        adapters: buildAdapters(lesson, { checkStep: acceptedAnswerCheck(typedAnswer) }),
        lesson,
      });

      const answer = page.getByRole("textbox", {
        name: "In your own words: why is the electron drawn as a cloud?",
      });

      await focusOn(answer);
      await userEvent.keyboard(RIGHT_TYPED);
      await userEvent.keyboard("{Shift>}{Enter}{/Shift}");

      await expect.element(answer).toHaveValue(`${RIGHT_TYPED}\n`);

      await press("Backspace");

      const field = answer.element();

      field.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, isComposing: true, key: "Enter" }),
      );

      field.dispatchEvent(
        new InputEvent("beforeinput", {
          bubbles: true,
          cancelable: true,
          inputType: "insertLineBreak",
        }),
      );

      await expect.element(verdict("Correct!")).toBeVisible();
      await expect.element(answer).toHaveValue(RIGHT_TYPED);
    });
  });

  it("a turn keeps keyboard focus on the button pressed, or on Continue where the next screen has none, and leaves a pointer's focus alone", async () => {
    await atViewport(DESKTOP, async () => {
      openLesson({
        steps: [
          teachingStep("check"),
          explanationStep({ text: "Electrons spread out.", title: "First idea" }),
          explanationStep({ text: "Clouds show chances.", title: "Second idea" }),
        ],
      });

      const previous = page.getByRole("button", { name: "Previous screen" });
      const primary = page.getByRole("button", { name: /^(?:Next|Continue)/u });

      await press("2");
      await press("Enter");

      await expect.element(verdict("Correct!")).toBeVisible();

      await press("Enter");

      await expect.element(page.getByRole("heading", { name: "First idea" })).toBeVisible();

      await tabTo(primary);
      await press("Enter");

      await expect.element(page.getByRole("heading", { name: "Second idea" })).toBeVisible();
      await expect.element(primary).toHaveFocus();

      await tabTo(previous);
      await press("Enter");

      await expect.element(page.getByRole("heading", { name: "First idea" })).toBeVisible();
      await expect.element(previous).toHaveFocus();

      await press("Enter");

      await expect.element(verdict("Correct!")).toBeVisible();
      await expect.element(primary).toHaveFocus();

      await press("ArrowRight");

      await expect.element(page.getByRole("heading", { name: "First idea" })).toBeVisible();
      await expect.element(primary).toHaveFocus();

      await previous.click();

      await expect.element(verdict("Correct!")).toBeVisible();
      await expect.element(primary).not.toHaveFocus();
    });
  });

  it("a click that turns the screen lets go of focus at once, so keys pressed before the next frame act on the new screen", async () => {
    await atViewport(DESKTOP, async () => {
      openLesson({
        steps: [
          explanationStep({ text: "Electrons spread out.", title: "First idea" }),
          teachingStep("check"),
        ],
      });

      const next = page.getByRole("button", { name: /^Continue/u }).element();

      // Checked within the click's task: a frame would let the browser drop the focus itself.
      next.focus();

      next.dispatchEvent(
        new PointerEvent("click", { bubbles: true, detail: 1, pointerType: "mouse" }),
      );

      await Promise.resolve();

      expect(document.activeElement).toBe(document.body);
      await expect.element(page.getByRole("radiogroup")).toBeVisible();
    });
  });

  it("a key that turns onto an unanswered question lands on its Check, which takes focus before it can run", async () => {
    await atViewport(DESKTOP, async () => {
      openLesson({
        steps: [
          explanationStep({ text: "Electrons spread out.", title: "First idea" }),
          teachingStep("check"),
        ],
      });

      await tabTo(page.getByRole("button", { name: /^Continue/u }));
      await press("Enter");

      await expect.element(page.getByRole("radiogroup")).toBeVisible();
      await expect.element(page.getByRole("button", { name: /^Check/u })).toHaveFocus();
    });
  });

  it("a pending written check keeps both exits guarded through failure and releases them after saving", async () => {
    const typedAnswer = teachingStep("typedAnswer");
    const lesson = buildLesson([typedAnswer, teachingStep("summary")]);
    const pending = Promise.withResolvers<Awaited<ReturnType<LessonPlayerAdapters["checkStep"]>>>();

    const checkStep = vi
      .fn<LessonPlayerAdapters["checkStep"]>()
      .mockReturnValueOnce(pending.promise)
      .mockImplementationOnce(acceptedAnswerCheck(typedAnswer));

    const { onExit } = renderLessonPlayer({
      adapters: buildAdapters(lesson, { checkStep }),
      lesson,
    });

    const answer = page.getByRole("textbox", {
      name: "In your own words: why is the electron drawn as a cloud?",
    });

    await answer.fill(RIGHT_TYPED);
    const check = page.getByRole("button", { exact: true, name: "Check" });
    await check.click();

    await expect.poll(() => checkStep.mock.calls.length).toBe(1);
    await expect.element(check).toHaveAttribute("aria-busy", "true");
    await expect.element(check).toBeDisabled();

    await page.getByRole("link", { exact: true, name: "Leave" }).click();
    const leave = page.getByRole("alertdialog", { name: "Leave for now?" });

    await expect.element(leave).toBeVisible();

    await leave.getByRole("button", { name: "Keep writing" }).click();
    await pressOnPage("Escape");

    await expect.element(leave).toBeVisible();

    await leave.getByRole("button", { name: "Keep writing" }).click();

    expect(onExit).not.toHaveBeenCalled();

    await act(async () => {
      pending.resolve({ status: "failed" });
      await pending.promise;
    });

    await expect.element(answer).toHaveValue(RIGHT_TYPED);

    await page.getByRole("link", { exact: true, name: "Leave" }).click();

    await expect.element(leave).toBeVisible();

    await leave.getByRole("button", { name: "Keep writing" }).click();
    await pressOnPage("Escape");

    await expect.element(leave).toBeVisible();

    await leave.getByRole("button", { name: "Keep writing" }).click();

    expect(onExit).not.toHaveBeenCalled();

    await page.getByRole("button", { exact: true, name: "Check" }).click();

    await expect.element(verdict("Correct!")).toBeVisible();
    await expect.element(page.getByRole("link", { exact: true, name: "Leave" })).toBeVisible();

    await pressOnPage("Escape");

    expect(onExit).toHaveBeenCalledOnce();
    await expect.element(leave).not.toBeInTheDocument();
  });

  it("a word bank keeps keyboard focus on the words as they go in and come out, and leaves a pointer's focus alone", async () => {
    await atViewport(DESKTOP, async () => {
      renderLessonPlayer({
        lesson: buildLesson(
          [languageStep("reading"), languageStep("fillBlank"), teachingStep("summary")],
          { language: "pt", targetLanguage: "en" },
        ),
      });

      const check = page.getByRole("button", { name: /^Check/u });

      await expect.element(bankTile("rent")).toBeVisible();

      await bankTile(bankWord(0)).click();

      await expect.element(bankTile(bankWord(1))).not.toHaveFocus();

      await placedWord(1, bankWord(0)).click();

      await expect.element(bankTile(bankWord(0))).not.toHaveFocus();

      pressWithScreenReader(bankTile(bankWord(0)));

      await expect.element(bankTile(bankWord(1))).toHaveFocus();

      pressWithScreenReader(placedWord(1, bankWord(0)));

      await expect.element(bankTile(bankWord(0))).toHaveFocus();

      await tabTo(bankTile(bankWord(0)));
      await press("Enter");

      await expect.element(bankTile(bankWord(1))).toHaveFocus();

      await pressEnterOn(bankTile(bankWord(-1)));

      await expect.element(bankTile(bankWord(-2))).toHaveFocus();

      await press("Enter");

      await expect.element(bankTile(bankWord(-3))).toHaveFocus();

      await pressEnterOn(placedWord(3, bankWord(-2)));

      await expect.element(placedWord(2, bankWord(-1))).toHaveFocus();

      await pressEnterOn(placedWord(1, bankWord(0)));

      await expect.element(placedWord(1, bankWord(-1))).toHaveFocus();

      await press("Enter");

      await expect.element(bankTile(bankWord(-1))).toHaveFocus();

      for (const word of ["how", "much", "is", "the", "rent"]) {
        // oxlint-disable-next-line no-await-in-loop -- The words go in one at a time, in order.
        await pressEnterOn(bankTile(word));
      }

      await expect.element(check).toHaveFocus();

      await press("Enter");

      await expect.element(verdict("Correct!")).toBeVisible();

      await press("Enter");

      await expect.element(page.getByText("The electron is drawn as a")).toBeVisible();

      await pressEnterOn(bankTile("orbit"));

      await expect.element(check).toHaveFocus();

      await pressEnterOn(page.getByRole("button", { name: "Blank 1: orbit. Remove." }));

      await expect.element(bankTile("orbit")).toHaveFocus();
    });
  });

  it.each<[string, () => PlayableLibraryStep]>([
    ["a listening step", listeningWithAudio],
    [
      "a spoken step answered by listening",
      () => ({ ...spokenAnswerStep(), listening: listeningWithAudio().exercise }),
    ],
  ])(
    "%s plays as it shows; Enter on its play button checks the answer, playing only while there's nothing to check, and P plays",
    async (_, step) => {
      await atViewport(DESKTOP, async () => {
        const plays = countPlays();

        renderLessonPlayer({
          lesson: buildLesson([step(), teachingStep("summary")], {
            language: "pt",
            targetLanguage: "en",
          }),
        });

        const play = page.getByRole("button", { name: "Play pronunciation" });

        await expect.poll(() => plays.mock.calls.length).toBeGreaterThan(0);
        await expect.element(play).toBeVisible();

        const shown = plays.mock.calls.length;

        await pressEnterOn(play);

        await expect.poll(() => plays.mock.calls.length).toBe(shown + 1);

        for (const word of ["quanto", "é", "o", "aluguel"]) {
          // oxlint-disable-next-line no-await-in-loop -- The words go in one at a time, in order.
          await bankTile(word).click();
        }

        await play.click();

        await expect.poll(() => plays.mock.calls.length).toBe(shown + 2);
        await expect.element(play).toHaveFocus();

        await press("Enter");

        await expect.element(verdict("Correct!")).toBeVisible();

        await press("p");

        await expect.poll(() => plays.mock.calls.length).toBe(shown + 3);
        await expect.element(play).toBeVisible();

        document.body.dispatchEvent(
          new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "P" }),
        );

        await expect.poll(() => plays.mock.calls.length).toBe(shown + 4);

        await press("Enter");

        await expect.element(page.getByRole("heading", { name: "Summary" })).toBeVisible();
        expect(plays).toHaveBeenCalledTimes(shown + 4);
      });
    },
  );

  it("a held Enter presses a focused button once, so it neither empties the word bank nor skips the feedback", async () => {
    await atViewport(DESKTOP, async () => {
      renderLessonPlayer({
        lesson: buildLesson([languageStep("reading"), teachingStep("summary")], {
          language: "pt",
          targetLanguage: "en",
        }),
      });

      await focusOn(bankTile("how"));
      await userEvent.keyboard("{Shift>}{Enter>8}{/Enter}{/Shift}");
      await expectCount(page.getByRole("group", { name: "Your answer" }).getByRole("button"), 1);

      for (const word of ["much", "is", "the", "rent"]) {
        // oxlint-disable-next-line no-await-in-loop -- The words go in one at a time, in order.
        await pressEnterOn(bankTile(word));
      }

      await expect.element(page.getByRole("button", { name: /^Check/u })).toHaveFocus();

      await userEvent.keyboard("{Enter>8}{/Enter}");

      await expect.element(verdict("Correct!")).toBeVisible();
      await expect.element(page.getByRole("heading", { name: "Summary" })).not.toBeInTheDocument();
    });
  });

  it("a reply keeps keyboard focus in the word bank once it has as many words as the example reply, since another length can be right", async () => {
    const reply = getPreviewEntry("language-reply-later");
    assert(reply);

    await atViewport(DESKTOP, async () => {
      renderLessonPlayer({ lesson: previewLesson(reply, "answering") });

      for (const word of ["how", "much", "is", "the", "rent"]) {
        // oxlint-disable-next-line no-await-in-loop -- The words go in one at a time, in order.
        await pressEnterOn(bankTile(word));
      }

      await expectCount(page.getByRole("group", { name: "Your answer" }).getByRole("button"), 5);

      await expect.element(page.getByRole("button", { name: /^Send/u })).not.toHaveFocus();

      expect(
        page.getByRole("group", { name: "Word bank" }).element().contains(document.activeElement),
      ).toBe(true);
    });
  });

  it("returns from Screen options to the line handle until Check is ready, then to the action", async () => {
    await atViewport(SHORT_DESKTOP, async () => {
      openLesson({ steps: [activityStep({ content: activityContentFixtures.lineCrossing })] });

      const supply = page.getByRole("slider", { name: "Move the line Supply" });
      const content = page.getByRole("main", { name: "Lesson content" }).element();

      await expect.element(supply).toBeVisible();

      content.scrollTop = content.scrollHeight;
      const position = content.scrollTop;

      expect(position).toBeGreaterThan(0);

      await dismissOptions();

      await expect.element(supply).toHaveFocus();
      expect(content.scrollTop).toBe(position);

      await press("ArrowLeft");
      await dismissOptions();

      await expect.element(page.getByRole("button", { name: /^Check/u })).toHaveFocus();

      await press("Enter");
      await expectVerdict("Correct!");

      await dismissOptions();

      await expect.element(page.getByRole("button", { name: /^Continue/u })).toHaveFocus();
    });
  });

  it("a number field below the action bar leaves the left arrow to the lesson", async () => {
    await atViewport(SHORT_DESKTOP, async () => {
      openLesson({
        steps: [
          explanationStep({ text: "Read first.", title: "Before" }),
          activityStep({ content: activityContentFixtures.formulaModel }),
        ],
      });

      await press("ArrowRight");

      await expect.element(valueInput()).toBeVisible();

      await press("ArrowLeft");

      await expect
        .element(page.getByRole("main").getByRole("heading", { name: "Before" }))
        .toBeVisible();
    });
  });

  it("an activity keeps digits in its field, and Enter checks the number", async () => {
    await atViewport(DESKTOP, async () => {
      openLesson({ steps: [activityStep({ content: activityContentFixtures.numberLine })] });

      const value = valueInput();

      await expect.element(value).toHaveFocus();

      await press("5");

      await expect.element(value).toHaveValue("5");

      await press("Enter");
      await expectVerdict("Correct!");
    });
  });
});
