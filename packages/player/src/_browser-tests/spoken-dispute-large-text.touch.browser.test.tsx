import { type PronunciationReviewsView } from "@zoonk/core/language/pronunciation/pronunciation-contract";
import { type SpokenAnswerGrade } from "@zoonk/core/library/language/spoken-answer-contract";
import { PronunciationReviewScreen } from "@zoonk/learn/language/pronunciation/pronunciation-review-screen";
import { type SpokenTakeRequests } from "@zoonk/learn/speech/spoken-dispute";
import { settleAnimations } from "@zoonk/testing/accessibility/scan";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { atLargeTextOnSmallPhone, cutOffLabels } from "../_test-utils/large-text";
import { renderLearnScreen } from "../_test-utils/learn-screen";
import { allowMicrophone } from "../_test-utils/microphone";
import { buildAdapters, renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { stubTutorApi } from "../_test-utils/tutor-api";
import { buildTutor } from "../_test-utils/tutor-config";
import { buildLesson } from "../preview/preview-lesson";
import { spokenAnswerStep, teachingStep } from "../preview/preview-steps";

const TAKES: SpokenTakeRequests = {
  dispute: async () => ({ recording: "wanted", status: "disputed" }),
  sendRecording: async () => "stored",
};

const MISSED_TAKE: SpokenAnswerGrade = {
  attemptId: crypto.randomUUID(),
  disputeId: crypto.randomUUID(),
  explanation: "End “cloud” with a clear “d”.",
  isCorrect: false,
  score: 0.8,
  transcript: "The electron is a crowd",
  words: [{ heard: "crowd", status: "different", text: "cloud" }],
  wordsToPractice: [],
};

const REVIEWS: PronunciationReviewsView = {
  goalId: crypto.randomUUID(),
  language: "en",
  nextDay: null,
  sentences: [
    {
      audioUrl: null,
      id: crypto.randomUUID(),
      pieces: [
        { focus: false, text: "Is the apartment " },
        { focus: true, text: "still" },
        { focus: false, text: " available?" },
      ],
      respelling: "STIL",
      romanization: null,
      tip: null,
      word: "still",
    },
  ],
};

async function sayIt() {
  await page.getByRole("button", { exact: true, name: "Record" }).click();
  await page.getByRole("button", { name: /^Stop/u }).click();
}

/** The first match on screen: Explain's sheet keeps a hidden copy of the verdict. */
function box(selector: string) {
  const boxes = [...document.querySelectorAll(selector)].map((match) =>
    match.getBoundingClientRect(),
  );

  return boxes.find((found) => found.height > 0) ?? new DOMRect();
}

const BAR_WORD = "[data-slot='bottom-bar'] [data-slot='verdict-word']";

/**
 * What of the verdict's own line the task's top bar hides once the bar has stopped rising: nothing
 * while the bar stays under it.
 */
async function verdictLineUnderTopBar() {
  await expect.poll(() => settleAnimations(1000)).toBe(0);

  const top = box("[data-task-header]").bottom;
  const bar = box("[data-slot='bottom-bar']").top;
  const word = box(BAR_WORD);
  const shown = document.elementFromPoint(word.left + 2, word.top + word.height / 2);

  return {
    barReachesUnder: Math.max(0, Math.round(top - bar)),
    wordCovered: !shown?.closest("[data-slot='verdict-word']"),
  };
}

const CLEAR = { barReachesUnder: 0, wordCovered: false };

/** Whether "Send recording" can be pressed once the band scrolls to it, as a learner would. */
function sendInReach() {
  const send = document.querySelector("[data-slot='bottom-bar-band-foot'] button");

  if (!send) {
    return false;
  }

  send.scrollIntoView({ block: "nearest" });
  const at = send.getBoundingClientRect();

  return send.contains(document.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2));
}

function renderSayItAgain() {
  renderLearnScreen(
    <PronunciationReviewScreen
      actions={{
        answer: async () => ({
          grade: {
            attemptId: crypto.randomUUID(),
            disputeId: crypto.randomUUID(),
            isCorrect: false,
            pieces: [
              { heard: null, status: null, text: "Is the apartment " },
              { heard: "steel", status: "different", text: "still" },
              { heard: null, status: null, text: " available?" },
            ],
          },
          status: "graded",
        }),
        finish: async () => null,
        spokenTakes: TAKES,
      }}
      exitHref="/today"
      reviews={REVIEWS}
    />,
  );
}

describe("a wrong spoken verdict on a 320 px phone with large text", () => {
  it("keeps the lesson's verdict line under the top bar, “I said it right” on screen and “Send recording” in reach, at 200% text", async () => {
    allowMicrophone();
    await atLargeTextOnSmallPhone();
    const lesson = buildLesson([spokenAnswerStep(), teachingStep("summary")]);
    stubTutorApi({ lesson });

    renderLessonPlayer({
      adapters: buildAdapters(lesson, {
        gradeSpokenAnswer: async () => ({ grade: MISSED_TAKE, status: "graded" }),
        spokenTakes: TAKES,
      }),
      lesson,
      tutor: buildTutor(),
    });

    await sayIt();
    const action = page.getByRole("button", { name: "I said it right" });

    await expect.element(action).toBeVisible();

    expect(cutOffLabels()).toStrictEqual([]);
    await expect(verdictLineUnderTopBar()).resolves.toStrictEqual(CLEAR);

    // Too wide beside the verdict's word, the action takes the next line, still at its end.
    const header = box("[data-slot='verdict-header']");
    const placed = action.element().getBoundingClientRect();

    expect(placed.top).toBeGreaterThan(box(BAR_WORD).bottom);
    expect(Math.round(header.right - placed.right)).toBe(0);

    await action.click();

    await expect.element(page.getByRole("heading", { name: "Not counted" })).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Send recording" })).toBeInTheDocument();
    await expect(verdictLineUnderTopBar()).resolves.toStrictEqual(CLEAR);
    expect(sendInReach()).toBe(true);

    await page.getByRole("button", { name: "Send recording" }).click();

    await expect.element(page.getByText("Recording sent")).toBeVisible();
    await expect(verdictLineUnderTopBar()).resolves.toStrictEqual(CLEAR);
  });

  // English "Try again" runs as wide at 300% text as Portuguese "Tentar de novo" does at 200%.
  it("keeps 'Say it again''s “I said it right” and Try again whole at 300% text", async () => {
    allowMicrophone();
    await atLargeTextOnSmallPhone("300%");

    renderSayItAgain();

    await sayIt();

    await expect.element(page.getByRole("button", { name: "I said it right" })).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Try again" })).toBeVisible();

    expect(cutOffLabels()).toStrictEqual([]);
  });

  it("keeps 'Say it again''s verdict line under the top bar and “Send recording” in reach at 200% text", async () => {
    allowMicrophone();
    await atLargeTextOnSmallPhone();
    renderSayItAgain();

    await sayIt();

    await expect.element(page.getByRole("button", { name: "I said it right" })).toBeVisible();
    await expect(verdictLineUnderTopBar()).resolves.toStrictEqual(CLEAR);

    await page.getByRole("button", { name: "I said it right" }).click();

    await expect.element(page.getByRole("heading", { name: "Not counted" })).toBeVisible();
    await expect(verdictLineUnderTopBar()).resolves.toStrictEqual(CLEAR);
    expect(sendInReach()).toBe(true);
  });
});
