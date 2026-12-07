import { translateExamWords } from "@zoonk/ai/tasks/research/translate-exam-words";
import { recordChoiceOptions } from "@zoonk/core/library/exams/record-choice-options";
import { ensureGoalExamWords } from "@zoonk/core/library/exams/words/ensure-exam-words";
import { checkedExamPublication } from "@zoonk/core/library/exams/words/exam-publication";
import { loadLearnerBlueprint } from "@zoonk/core/library/exams/words/learner-exam";
import { prisma } from "@zoonk/db";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it, vi } from "vitest";
import {
  EGE_ROW,
  EGE_WORDS,
} from "../../../../../packages/core/src/library/exams/words/_test-utils/ege-exam";
import { taskResult } from "../_test-utils/recorded-outputs";
import { ensureExamWords } from "./exam-words";
import { publishWithExamWords } from "./publish-exam-words";

describe(publishWithExamWords, () => {
  it("registers before the first model call and words a racing lookup before it is published", async () => {
    const exam = await examBlueprintFixture(EGE_ROW);
    const key = { examBlueprintId: exam.id, language: "en" };
    const analytics = { contentScope: "shared" as const };
    const began = Promise.withResolvers<null>();
    const release = Promise.withResolvers<null>();
    const found = Promise.withResolvers<null>();
    const words = new Map(Object.entries({ ...EGE_WORDS, "Основной период": "Main sitting" }));
    const batches: string[][] = [];

    vi.mocked(translateExamWords).mockImplementation(async ({ lines }) => {
      batches.push(lines.map(({ text }) => text));
      began.resolve(null);
      await release.promise;

      return taskResult({
        words: Object.fromEntries(lines.map(({ text }) => [text, words.get(text) ?? text])),
      });
    });

    const first = ensureExamWords({ ...key, analytics, wait: "learner" });
    await began.promise;
    const joined = ensureExamWords({ ...key, analytics, wait: "later" });

    const publish = () =>
      checkedExamPublication(() =>
        recordChoiceOptions({
          board: null,
          edition: "Основной период",
          examBlueprintId: exam.id,
          options: 4,
          source: null,
        }),
      );

    const lookup = publishWithExamWords(
      async () => {
        const result = await publish();

        if ("pending" in result) {
          found.resolve(null);
        }

        return result;
      },
      analytics,
      "later",
    );

    try {
      await found.promise;

      const stored = await prisma.examBlueprint.findUniqueOrThrow({
        include: { words: true },
        where: { id: exam.id },
      });

      expect(stored.words).toMatchObject([{ language: "en" }]);
      expect(stored.structure).not.toHaveProperty("pastOptions");
    } finally {
      release.resolve(null);
    }

    await Promise.all([first, joined, lookup]);

    await expect(loadLearnerBlueprint({ ...key, wording: "store" })).resolves.toMatchObject({
      structure: { pastOptions: { edition: "Main sitting" } },
    });

    expect(batches).toHaveLength(2);
    expect(batches[1]).toStrictEqual(["Основной период"]);
  });

  it("fills a word added by a previous release after the language was marked ready", async () => {
    const { id: examBlueprintId } = await examBlueprintFixture({
      ...EGE_ROW,
      name: "Новый экзамен",
    });

    await prisma.examBlueprintWords.create({
      data: { examBlueprintId, language: "en", wordedAt: new Date(), words: EGE_WORDS },
    });

    vi.mocked(translateExamWords).mockResolvedValue(
      taskResult({ words: { "Новый экзамен": "New exam" } }),
    );

    await ensureGoalExamWords({ examBlueprintId, language: "en" });

    await expect(
      loadLearnerBlueprint({ examBlueprintId, language: "en", wording: "store" }),
    ).resolves.toMatchObject({ name: "New exam" });

    expect(translateExamWords).toHaveBeenCalledOnce();
  });

  it("refuses a translation into a language the app cannot display", async () => {
    const { id: examBlueprintId } = await examBlueprintFixture({ ...EGE_ROW, language: "es" });

    await expect(
      ensureExamWords({
        analytics: { contentScope: "shared" },
        examBlueprintId,
        language: "ru",
        wait: "learner",
      }),
    ).rejects.toThrow("Unsupported");

    expect(translateExamWords).not.toHaveBeenCalled();
    await expect(prisma.examBlueprintWords.count({ where: { examBlueprintId } })).resolves.toBe(0);
  });
});
