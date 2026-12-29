import { voiceClipWithModel } from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import { generateAlphabetLesson } from "@zoonk/ai/tasks/language/alphabet-lesson";
import { generateLanguageLesson } from "@zoonk/ai/tasks/language/language-lesson";
import { getReadingLessonKey } from "@zoonk/core/library/language/reading/reading-lesson-identity";
import { db, foundRow } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { taskResult } from "@zoonk/testing/task-result";
import { describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { mockClipVoice } from "../../../../../packages/core/src/audio/_test-utils/clip-voice";
import { serveStoredFiles } from "../_test-utils/stored-files";
import { readingReviewWorkflow } from "../quality/reading-review-workflow";
import { lessonContentWorkflow } from "./lesson-content-workflow";

describe("a chapter's reading lesson", () => {
  it("is written by its own writer, with every sign voiced, then reviewed", async () => {
    serveStoredFiles();
    mockClipVoice();

    vi.mocked(generateAlphabetLesson).mockImplementation(async ({ signs }) =>
      taskResult(
        {
          canDo: "Leia as primeiras letras.",
          description: "Suas primeiras letras russas.",
          intro: [],
          letters: signs.map((symbol) => ({
            audioText: symbol,
            forms: [],
            ipa: "/x/",
            pronunciation: `Ouça ${symbol}.`,
            readingAid: "x",
            symbol,
          })),
          script: "Cirílico",
          summary: ["Leia uma letra por vez."],
          title: "Leia oi",
        },
        { model: "openai/gpt-6-luna" },
      ),
    );

    const { id: lessonId } = await libraryLessonFixture({
      identityKey: getReadingLessonKey({ number: 1, targetLanguage: "bg" }),
      language: "pt",
      targetLanguage: "bg",
    });

    await expect(lessonContentWorkflow({ lessonId })).resolves.toStrictEqual({
      lessonId,
      status: "ready",
    });

    const lesson = foundRow(
      await db.query.lessons.findFirst({
        where: { id: lessonId },
        with: { steps: { where: { kind: "alphabet" } } },
      }),
    );

    expect(lesson.contentStatus).toBe("completed");
    expect(lesson.steps.length).toBeGreaterThan(0);
    expect(voiceClipWithModel).toHaveBeenCalledTimes(lesson.steps.length);
    expect(generateLanguageLesson).not.toHaveBeenCalled();

    expect(start).toHaveBeenCalledWith(readingReviewWorkflow, [
      expect.objectContaining({ lessonId, version: 1 }),
    ]);
  });
});
