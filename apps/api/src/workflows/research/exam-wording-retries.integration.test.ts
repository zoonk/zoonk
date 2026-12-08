import { translateExamWords } from "@zoonk/ai/tasks/research/translate-exam-words";
import { ensureGoalExamWords } from "@zoonk/core/library/exams/words/ensure-exam-words";
import { prisma } from "@zoonk/db";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { EGE_ROW } from "../../../../../packages/core/src/library/exams/words/_test-utils/ege-exam";
import { taskResult } from "../_test-utils/recorded-outputs";
import { wordExamWorkflow } from "./word-exam-workflow";

vi.mock("@zoonk/ai/tasks/research/translate-exam-words", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  translateExamWords: vi.fn(),
}));

describe(wordExamWorkflow, () => {
  it("records a rejected batch only after the model step exhausts its retries", async () => {
    const exam = await examBlueprintFixture(EGE_ROW);
    const key = { examBlueprintId: exam.id, language: "en" };
    const states: (Date | null | undefined)[] = [];

    vi.mocked(translateExamWords).mockImplementation(async ({ lines }) => {
      const row = await prisma.examBlueprintWords.findUnique({ where: { blueprintLanguage: key } });
      states.push(row?.wordingFailedAt);
      return taskResult({ words: Object.fromEntries(lines.map(({ text }) => [text, text])) });
    });

    const run = await start(wordExamWorkflow, [key]);

    await expect(run.returnValue).rejects.toThrow();
    expect(states).toStrictEqual([null, null, null, null]);

    await expect(
      prisma.examBlueprintWords.findUnique({ where: { blueprintLanguage: key } }),
    ).resolves.toMatchObject({ wordingFailedAt: expect.any(Date), wordingOwner: null });

    await expect(ensureGoalExamWords(key)).rejects.toThrow();
    expect(translateExamWords).toHaveBeenCalledTimes(4);
  });
});
