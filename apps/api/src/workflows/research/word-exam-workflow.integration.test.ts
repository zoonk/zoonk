import { translateExamWords } from "@zoonk/ai/tasks/research/translate-exam-words";
import { loadLearnerBlueprint } from "@zoonk/core/library/exams/words/learner-exam";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import {
  EGE_ROW,
  EGE_WORDS,
} from "../../../../../packages/core/src/library/exams/words/_test-utils/ege-exam";
import { taskResult } from "../_test-utils/recorded-outputs";
import { wordExamWorkflow } from "./word-exam-workflow";

vi.mock("@zoonk/ai/tasks/research/translate-exam-words", async (original) => ({
  ...(await original<object>()),
  translateExamWords: vi.fn(),
}));

describe(wordExamWorkflow, () => {
  it("saves the translated pass mark after a temporary failure", async () => {
    const exam = await examBlueprintFixture(EGE_ROW);
    const input = { examBlueprintId: exam.id, language: "en" };

    vi.mocked(translateExamWords)
      .mockRejectedValueOnce(new Error("Wording unavailable"))
      .mockResolvedValue(taskResult({ words: EGE_WORDS }));

    const run = await start(wordExamWorkflow, [input]);
    await run.returnValue;

    expect(translateExamWords).toHaveBeenCalledTimes(2);

    await expect(loadLearnerBlueprint({ ...input, wording: "read" })).resolves.toMatchObject({
      structure: {
        rules: expect.arrayContaining([
          expect.objectContaining({ kind: "passMark", text: "Minimum score: 27 out of 100." }),
        ]),
      },
    });
  });
});
