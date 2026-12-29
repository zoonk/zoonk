import { randomUUID } from "node:crypto";
import { voiceClipWithModel } from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import { fixAlphabetLesson } from "@zoonk/ai/tasks/language/alphabet-lesson";
import { checkLessonQuality } from "@zoonk/ai/tasks/quality/lesson-quality-check";
import { db } from "@zoonk/db";
import { taskResult } from "@zoonk/testing/task-result";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { voicedClip } from "../../../../../packages/core/src/audio/_test-utils/clip-voice";
import { publishCyrillic } from "../_test-utils/published-alphabet-lesson";
import { serveStoredFiles } from "../_test-utils/stored-files";
import { alphabetReviewWorkflow } from "./alphabet-review-workflow";

vi.mock("@zoonk/ai/tasks/audio/voice-clip-with-model", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  voiceClipWithModel: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/language/alphabet-lesson", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  fixAlphabetLesson: vi.fn(),
  generateAlphabetLesson: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/quality/lesson-quality-check", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  checkLessonQuality: vi.fn(),
}));

// Steps upload to Vercel Blob, which has no store in tests.
vi.mock("@vercel/blob", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  del: vi.fn(),
  put: vi.fn(async (pathname: string) => ({
    pathname,
    url: `https://blob.test/${randomUUID()}/${pathname}`,
  })),
}));

function review(screens: number[]) {
  return taskResult({
    issues: screens.map((screen) => ({
      fix: "Use a sound the learner knows.",
      problem: "The cue compares it with a sound it doesn't have.",
      screen,
    })),
  });
}

describe(alphabetReviewWorkflow, () => {
  beforeEach(() => {
    serveStoredFiles();
    vi.mocked(checkLessonQuality).mockReset();
    vi.mocked(fixAlphabetLesson).mockReset();
    vi.mocked(voiceClipWithModel).mockReset().mockResolvedValue(voicedClip());
  });

  it("voices each new clip of a fix on its own, giving a failed clip to the next voice", async () => {
    const { lessonId } = await publishCyrillic();

    vi.mocked(checkLessonQuality)
      .mockResolvedValueOnce(review([2, 4]))
      .mockResolvedValue(review([]));

    vi.mocked(fixAlphabetLesson).mockImplementation(async ({ lesson }) =>
      taskResult({
        ...lesson,
        letters: lesson.letters.map((letter) =>
          ["в", "о"].includes(letter.symbol)
            ? letter
            : {
                ...letter,
                audioText: `${letter.symbol}о`,
                pronunciation: `Ouça ${letter.symbol}о (${letter.readingAid}o).`,
              },
        ),
      }),
    );

    const failing = new Set(["хо"]);

    vi.mocked(voiceClipWithModel).mockImplementation(async ({ text }) =>
      failing.delete(text) ? { reason: "TTS failed", status: "rejected" } : voicedClip(),
    );

    const run = await start(alphabetReviewWorkflow, [{ lessonId, version: 1 }]);

    await expect(run.returnValue).resolves.toBe("republished");

    expect(checkLessonQuality).toHaveBeenCalledTimes(2);

    expect(
      vi
        .mocked(voiceClipWithModel)
        .mock.calls.map(([input]) => input.text)
        .toSorted(),
    ).toStrictEqual(["ко", "хо", "хо"]);

    const cards = await db.query.steps.findMany({
      orderBy: { position: "asc" },
      where: { kind: "alphabet", lessonId, retiredAt: { isNull: true } },
    });

    expect(cards.map((card) => card.content)).toMatchObject([
      { audioUrl: "https://blob.test/ва", symbol: "в" },
      { audioText: "хо", audioUrl: expect.stringContaining("https://blob.test/"), symbol: "х" },
      { audioUrl: "https://blob.test/о", symbol: "о" },
      { audioText: "ко", audioUrl: expect.stringContaining("https://blob.test/"), symbol: "к" },
    ]);
  });
});
