import { type PronunciationReviewsView } from "@zoonk/core/language/pronunciation/pronunciation-contract";
import { type SpokenAnswerGrade } from "@zoonk/core/library/language/spoken-answer-contract";
import { PronunciationReviewScreen } from "@zoonk/learn/language/pronunciation/pronunciation-review-screen";
import { type SpokenTakeRequests } from "@zoonk/learn/speech/spoken-dispute";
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
  dispute: async () => ({ status: "failed" }),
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

describe("a wrong spoken verdict on a 320 px phone with large text", () => {
  it("keeps the lesson's “I said it right” on screen at 200% text", async () => {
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
    await expect.element(page.getByRole("button", { name: "I said it right" })).toBeVisible();

    expect(cutOffLabels()).toStrictEqual([]);
  });

  // English "Try again" runs as wide at 300% text as Portuguese "Tentar de novo" does at 200%.
  it("keeps 'Say it again''s “I said it right” and Try again whole at 300% text", async () => {
    allowMicrophone();
    await atLargeTextOnSmallPhone("300%");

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

    await sayIt();
    await expect.element(page.getByRole("button", { name: "I said it right" })).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Try again" })).toBeVisible();

    expect(cutOffLabels()).toStrictEqual([]);
  });
});
