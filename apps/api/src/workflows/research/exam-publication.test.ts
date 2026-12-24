import { translateExamWords } from "@zoonk/ai/tasks/research/translate-exam-words";
import { recordSubjectQuestions } from "@zoonk/core/library/exams/record-subject-questions";
import {
  ensureGoalExamWords,
  listOwedExamWords,
} from "@zoonk/core/library/exams/words/ensure-exam-words";
import { checkedExamPublication } from "@zoonk/core/library/exams/words/exam-publication";
import { loadLearnerBlueprint } from "@zoonk/core/library/exams/words/learner-exam";
import { countRows, found, prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import {
  examBlueprintFixture,
  sourceChangeNoticeFixture,
  sourceFixture,
} from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import {
  EGE_ROW,
  EGE_WORDS,
} from "../../../../../packages/core/src/library/exams/words/_test-utils/ege-exam";
import { taskResult } from "../_test-utils/recorded-outputs";
import { ensureExamWords } from "./exam-words";
import { publishWithExamWords } from "./publish-exam-words";
import { recordExamDaysStep } from "./steps/exam-days-step";

describe(publishWithExamWords, () => {
  it("publishes a provisional lookup with its day named in the registered language", async () => {
    const date = "2099-06-10";
    const source = await sourceFixture({ extractedText: `Предварительное расписание\n${date}` });

    const exam = await examBlueprintFixture({
      ...EGE_ROW,
      edition: { ...EGE_ROW.edition, dates: [], year: 2099 },
      sourceId: source.id,
    });

    const key = { examBlueprintId: exam.id, language: "en" };

    await prisma.orm.public.ExamBlueprintWords.create({
      ...key,
      registered: true,
      words: EGE_WORDS,
    });

    vi.mocked(translateExamWords).mockResolvedValue(
      taskResult({ words: { "Основной период": "Main sitting" } }),
    );

    await publishWithExamWords(
      (deferred) =>
        recordExamDaysStep({
          deferred,
          examBlueprintId: exam.id,
          finding: {
            dates: [{ date, label: "Основной период", passage: date }],
            oneDatePerCandidate: false,
            source: { title: null, url: source.url! },
            status: "official",
          },
          sourceId: source.id,
        }),
      { contentScope: "shared" },
      "later",
    );

    await expect(loadLearnerBlueprint({ ...key, wording: "store" })).resolves.toMatchObject({
      edition: { dates: [], expectedFrom: { dates: [{ date, label: "Main sitting" }] } },
    });
  });

  it("registers before the first model call and words a racing lookup before it is published", async () => {
    const exam = await examBlueprintFixture(EGE_ROW);
    const key = { examBlueprintId: exam.id, language: "en" };
    const analytics = { contentScope: "shared" as const };
    const began = Promise.withResolvers<null>();
    const release = Promise.withResolvers<null>();
    const lookedUp = Promise.withResolvers<null>();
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
        recordSubjectQuestions({
          board: null,
          edition: "Основной период",
          examBlueprintId: exam.id,
          questions: [8],
          source: null,
          subjects: ["Алгебра"],
        }),
      );

    const lookup = publishWithExamWords(
      async () => {
        const result = await publish();

        if ("pending" in result) {
          lookedUp.resolve(null);
        }

        return result;
      },
      analytics,
      "later",
    );

    try {
      await lookedUp.promise;

      const stored = await prisma.orm.public.ExamBlueprint.where({ id: exam.id })
        .include("words")
        .firstOrThrow();

      expect(stored.words).toMatchObject([{ language: "en" }]);
      expect(stored.structure).not.toHaveProperty("pastQuestions");
    } finally {
      release.resolve(null);
    }

    await Promise.all([first, joined, lookup]);

    await expect(loadLearnerBlueprint({ ...key, wording: "store" })).resolves.toMatchObject({
      structure: { pastQuestions: { edition: "Main sitting" } },
    });

    expect(batches).toHaveLength(2);
    expect(batches[1]).toStrictEqual(["Основной период"]);
  });

  it("leaves a pooled connection free while ten independent translations are at the model", async () => {
    const exams = await Promise.all(
      Array.from({ length: 10 }, () => examBlueprintFixture(EGE_ROW)),
    );

    const allStarted = Promise.withResolvers<null>();
    const release = Promise.withResolvers<null>();
    let calls = 0;

    vi.mocked(translateExamWords).mockImplementation(async () => {
      calls += 1;

      if (calls === exams.length) {
        allStarted.resolve(null);
      }

      await release.promise;
      return taskResult({ words: EGE_WORDS });
    });

    const runs = exams.map(({ id }) =>
      ensureGoalExamWords({ examBlueprintId: id, language: "en" }),
    );

    try {
      await allStarted.promise;

      await expect(countRows(prisma.orm.public.User)).resolves.toStrictEqual(expect.any(Number));
    } finally {
      release.resolve(null);
      await Promise.all(runs);
    }
  }, 30_000);

  it("fills a word added by a previous release after the language was marked ready", async () => {
    const { id: examBlueprintId } = await examBlueprintFixture({
      ...EGE_ROW,
      name: "Новый экзамен",
    });

    await prisma.orm.public.ExamBlueprintWords.create({
      examBlueprintId,
      language: "en",
      wordedAt: new Date(),
      words: EGE_WORDS,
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

  it("publishes for English and keeps Japanese wording owed when its translation fails", async () => {
    const exam = await examBlueprintFixture(EGE_ROW);
    const user = await userFixture();

    await Promise.all(
      ["en", "ja"].map(async (language) => {
        await goalFixture({ examBlueprintId: exam.id, kind: "exam", language, userId: user.id });

        await prisma.orm.public.ExamBlueprintWords.create({
          examBlueprintId: exam.id,
          language,
          wordedAt: new Date(),
          words: EGE_WORDS,
        });
      }),
    );

    vi.mocked(translateExamWords).mockImplementation(async ({ language }) => {
      if (language === "ja") {
        throw new Error("Provider unavailable");
      }

      return taskResult({ words: { "Новая дата": "New date" } });
    });

    await publishWithExamWords(
      (deferred) =>
        checkedExamPublication(() =>
          recordSubjectQuestions({
            board: null,
            deferred,
            edition: "Новая дата",
            examBlueprintId: exam.id,
            questions: [8],
            source: null,
            subjects: ["Алгебра"],
          }),
        ),
      { contentScope: "shared" },
      "later",
    );

    await expect(
      loadLearnerBlueprint({ examBlueprintId: exam.id, language: "en", wording: "store" }),
    ).resolves.toMatchObject({ structure: { pastQuestions: { edition: "New date" } } });

    await expect(listOwedExamWords(null)).resolves.not.toContainEqual({
      examBlueprintId: exam.id,
      language: "en",
    });

    await expect(listOwedExamWords(null)).resolves.toContainEqual({
      examBlueprintId: exam.id,
      language: "ja",
    });
  });

  it("owes an official text change that arrived outside research", async () => {
    const exam = await examBlueprintFixture(EGE_ROW);
    const { id: userId } = await userFixture();
    await goalFixture({ examBlueprintId: exam.id, kind: "exam", language: "en", userId });

    const tick = new Date();

    await prisma.orm.public.ExamBlueprintWords.create({
      examBlueprintId: exam.id,
      language: "en",
      wordedAt: tick,
      words: EGE_WORDS,
    });

    await found(
      prisma.orm.public.ExamBlueprint.where({ id: exam.id }).updateAll({
        name: "Новый экзамен",
        updatedAt: tick,
      }),
    );

    await expect(listOwedExamWords(null)).resolves.toContainEqual({
      examBlueprintId: exam.id,
      language: "en",
    });
  });

  it("leaves a legacy language cached until a learner uses it", async () => {
    const exam = await examBlueprintFixture(EGE_ROW);

    await prisma.orm.public.ExamBlueprintWords.create({
      examBlueprintId: exam.id,
      language: "en",
      registered: false,
      words: { ЕГЭ: "EGE" },
    });

    await publishWithExamWords(
      (deferred) =>
        checkedExamPublication(() =>
          recordSubjectQuestions({
            board: null,
            deferred,
            edition: "Основной период",
            examBlueprintId: exam.id,
            questions: [8],
            source: null,
            subjects: ["Алгебра"],
          }),
        ),
      { contentScope: "shared" },
      "later",
    );

    expect(translateExamWords).not.toHaveBeenCalled();

    vi.mocked(translateExamWords).mockResolvedValue(
      taskResult({ words: { ...EGE_WORDS, "Основной период": "Main sitting" } }),
    );

    await ensureGoalExamWords({ examBlueprintId: exam.id, language: "en" });

    expect(
      vi.mocked(translateExamWords).mock.calls[0]?.[0].lines.map((line) => line.text),
    ).not.toContain("ЕГЭ");

    await expect(
      prisma.orm.public.ExamBlueprintWords.where({
        examBlueprintId: exam.id,
        language: "en",
      }).first(),
    ).resolves.toMatchObject({ registered: true, words: { ЕГЭ: "EGE" } });
  });

  it("owes a notice caption added independently of the exam revision", async () => {
    const exam = await examBlueprintFixture(EGE_ROW);
    const [{ id: userId }, source] = await Promise.all([userFixture(), sourceFixture()]);
    await goalFixture({ examBlueprintId: exam.id, language: "en", userId });

    await prisma.orm.public.ExamBlueprintWords.create({
      examBlueprintId: exam.id,
      language: "en",
      wordedAt: new Date(),
      words: EGE_WORDS,
    });

    await sourceChangeNoticeFixture({
      examBlueprintId: exam.id,
      message: "Новая дата экзамена",
      sourceId: source.id,
    });

    await expect(listOwedExamWords(null)).resolves.toContainEqual({
      examBlueprintId: exam.id,
      language: "en",
    });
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

    await expect(
      countRows(prisma.orm.public.ExamBlueprintWords.where({ examBlueprintId })),
    ).resolves.toBe(0);
  });
});
