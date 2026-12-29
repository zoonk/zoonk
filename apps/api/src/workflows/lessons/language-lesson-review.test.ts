import { voiceClipWithModel } from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import {
  type LanguageLessonContent,
  fixLanguageLesson,
  generateLanguageLesson,
} from "@zoonk/ai/tasks/language/language-lesson";
import { checkLanguageLesson } from "@zoonk/ai/tasks/language/language-lesson-check";
import { generateLessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec";
import { db, foundRow, matching, tables } from "@zoonk/db";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { taskResult } from "@zoonk/testing/task-result";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import {
  languageConversation,
  languageLessonDraft,
  languagePatternTable,
} from "../../../../../packages/core/src/library/language/_test-utils/language-lesson-draft";
import { getLessonClipsToken, lessonClipsWorkflow } from "./lesson-clips-workflow";
import { lessonContentWorkflow } from "./lesson-content-workflow";

/**
 * The mocked review skips the task's 1-based numbering, so these are indexes: three word cards, then
 * the translation choices, second word first.
 */
const FIRST_CARD = 0;
const SECOND_CARD = 1;
const FIRST_WORD_CHOICE = 5;

const DRAFT = languageLessonDraft();

const OUTLINE_CAN_DO = "Perguntar quanto é o aluguel";
const OUTLINE_MINUTES = 3;

function review(issues: { problem: string; screen: number | null }[]) {
  return taskResult(
    { issues: issues.map((issue) => ({ ...issue, fix: "Use another form." })) },
    { model: "anthropic/claude-sonnet-5.5" },
  );
}

function fixWith(edit: (lesson: LanguageLessonContent) => LanguageLessonContent) {
  vi.mocked(fixLanguageLesson).mockImplementation(async ({ lesson }) =>
    taskResult(edit(structuredClone(lesson)), { model: "openai/gpt-6.1-terra" }),
  );
}

function withDistractors(lesson: LanguageLessonContent, index: number, distractors: string[]) {
  return {
    ...lesson,
    words: lesson.words.map((word, position) =>
      position === index ? { ...word, distractors } : word,
    ),
  };
}

function withDepositOf({ amount, valor }: { amount: string; valor: string }) {
  return {
    ...DRAFT,
    sentences: DRAFT.sentences.map((sentence, index) =>
      index === 1
        ? {
            ...sentence,
            sentence: `The deposit is ${amount} dollars`,
            translation: `A caução é de ${valor} dólares`,
          }
        : sentence,
    ),
  };
}

async function writeLanguageLesson(
  drafts: Awaited<ReturnType<typeof generateLanguageLesson>>[] = [],
  {
    setAside = false,
    specStatus = "completed",
    targetLanguage = "en",
  }: { setAside?: boolean; specStatus?: "completed" | "pending"; targetLanguage?: string } = {},
) {
  await aiOrganizationFixture();

  const chapter = await libraryChapterFixture({
    language: "pt",
    objectives: ["Alugar um apartamento"],
    targetLanguage,
  });

  const lesson = await libraryLessonFixture({
    canDo: OUTLINE_CAN_DO,
    estimatedMinutes: OUTLINE_MINUTES,
    homeChapterId: chapter.id,
    language: "pt",
    level: "intermediate",
    specStatus,
    targetLanguage,
    ...(setAside && {
      contentStatus: "failed" as const,
      heldBackDrafts: [
        {
          heldBackAt: "2026-11-30T16:11:34.160Z",
          model: "openai/gpt-6.1-terra",
          problems: [{ problem: "Write “HEH-ter”.", screen: 0 }],
          runId: "wrun_test",
        },
      ],
      setAsideAt: new Date("2026-11-30T16:14:10.757Z"),
    }),
  });

  vi.mocked(generateLanguageLesson).mockResolvedValue(
    taskResult(DRAFT, { model: "openai/gpt-6.1-terra" }),
  );

  for (const draft of drafts) {
    vi.mocked(generateLanguageLesson).mockResolvedValueOnce(draft);
  }

  const result = await lessonContentWorkflow({ lessonId: lesson.id, releaseSetAside: setAside });
  return { lessonId: lesson.id, result };
}

function readLesson(lessonId: string) {
  return db.query.lessons
    .findFirst({
      where: { id: lessonId },
      with: { words: { orderBy: { position: "asc" }, with: { word: true } } },
    })
    .then(foundRow);
}

describe("a language lesson's review", () => {
  beforeEach(() => {
    vi.mocked(voiceClipWithModel).mockResolvedValue({ reason: "No voice", status: "rejected" });
  });

  it("reviews the screens as learners will see them before publishing the lesson", async () => {
    vi.mocked(checkLanguageLesson).mockResolvedValue(review([]));

    const { lessonId, result } = await writeLanguageLesson();

    expect(result).toStrictEqual({ lessonId, status: "ready" });

    await expect(
      db.query.lessonQualityDecisions.findMany({ orderBy: { id: "asc" }, where: { lessonId } }),
    ).resolves.toMatchObject([
      { outcome: "passed", phase: "codeCheck" },
      { outcome: "passed", phase: "firstReview", reviewerRunId: expect.any(String) },
    ]);

    expect(checkLanguageLesson).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        learnerLanguage: "pt",
        screens: expect.arrayContaining([
          {
            content: expect.objectContaining({ options: expect.any(Array), prompt: "o aluguel" }),
            kind: "translation",
          },
        ]),
        targetLanguage: "en",
        writerModel: "openai/gpt-6.1-terra",
      }),
    );

    expect(fixLanguageLesson).not.toHaveBeenCalled();
  });

  it("writes a lesson nobody planned without planning it, keeping its outline's details", async () => {
    vi.mocked(checkLanguageLesson).mockResolvedValue(review([]));

    const { lessonId, result } = await writeLanguageLesson([], { specStatus: "pending" });

    expect(result).toStrictEqual({ lessonId, status: "ready" });
    expect(generateLessonSpec).not.toHaveBeenCalled();

    await expect(
      db.query.lessons
        .findFirst({
          columns: { canDo: true, estimatedMinutes: true, spec: true, specStatus: true },
          where: { id: lessonId },
        })
        .then(foundRow),
    ).resolves.toStrictEqual({
      canDo: OUTLINE_CAN_DO,
      estimatedMinutes: OUTLINE_MINUTES,
      spec: null,
      specStatus: "completed",
    });
  });

  it("publishes the conversation and pattern table the writer wrote, reviewed with the other screens", async () => {
    vi.mocked(checkLanguageLesson).mockResolvedValue(review([]));

    const { lessonId } = await writeLanguageLesson([
      taskResult(
        { ...DRAFT, conversation: languageConversation(), patternTable: languagePatternTable() },
        { model: "openai/gpt-6.1-terra" },
      ),
    ]);

    const activities = await db.query.steps.findMany({
      columns: { clipsOwedAt: true, content: true },
      orderBy: { position: "asc" },
      where: { kind: { in: ["activity", "reply"] }, lessonId },
    });

    expect(activities).toMatchObject([
      { clipsOwedAt: null, content: { template: "patternTable" } },
      { clipsOwedAt: expect.any(Date), content: { cue: "Pergunte o valor do aluguel." } },
      { clipsOwedAt: expect.any(Date), content: { cue: "Diga que vai ficar com o apartamento." } },
    ]);

    const links = await db.query.lessonSentences.findMany({
      orderBy: { position: "asc" },
      where: { lessonId },
      with: { sentence: true },
    });

    expect(links.map(({ sentence }) => sentence.sentence)).toStrictEqual([
      ...DRAFT.sentences.map(({ sentence }) => sentence),
      "I'll take it.",
    ]);

    expect(links.at(-1)?.ordersOwedAt).toBeInstanceOf(Date);

    expect(start).toHaveBeenCalledWith(lessonClipsWorkflow, [{ analytics: undefined, lessonId }], {
      hook: { token: getLessonClipsToken(lessonId) },
    });

    expect(checkLanguageLesson).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        screens: expect.arrayContaining([
          {
            content: expect.objectContaining({
              answer: "How much is the rent?",
              extraTiles: ["are", "many"],
            }),
            kind: "reply",
          },
        ]),
      }),
    );
  });

  it("publishes the lesson without a conversation it can't grade, and records why", async () => {
    vi.mocked(checkLanguageLesson).mockResolvedValue(review([]));
    const conversation = languageConversation();
    conversation.turns[1]!.reply.sentence = "Thanks!";

    const { lessonId, result } = await writeLanguageLesson([
      taskResult({ ...DRAFT, conversation }, { model: "openai/gpt-6.1-terra" }),
    ]);

    expect(result).toStrictEqual({ lessonId, status: "ready" });

    await expect(
      db.$count(tables.steps, matching.steps({ kind: "reply", lessonId })),
    ).resolves.toBe(0);

    await expect(
      db.query.lessonQualityDecisions.findFirst({ where: { lessonId, phase: "codeCheck" } }),
    ).resolves.toMatchObject({
      minor: [expect.objectContaining({ code: "droppedActivity", screen: null })],
      outcome: "passed",
    });
  });

  it("publishes the lesson as written when its writer finds the problem isn't real", async () => {
    vi.mocked(checkLanguageLesson).mockResolvedValue(
      review([{ problem: "The respelling is wrong.", screen: FIRST_CARD }]),
    );

    fixWith((lesson) => lesson);

    const { lessonId, result } = await writeLanguageLesson();

    expect(result).toStrictEqual({ lessonId, status: "ready" });
    expect(fixLanguageLesson).toHaveBeenCalledOnce();
    expect(checkLanguageLesson).toHaveBeenCalledOnce();
  });

  it("publishes the writer's fix without reviewing it again", async () => {
    vi.mocked(checkLanguageLesson).mockResolvedValue(
      review([
        { problem: "“grand inava” isn't a word.", screen: FIRST_WORD_CHOICE },
        { problem: "This option may be right too.", screen: SECOND_CARD },
      ]),
    );

    fixWith((lesson) => withDistractors(lesson, 0, ["the salary", "the fee", "the bill"]));

    const { lessonId, result } = await writeLanguageLesson();

    expect(result).toStrictEqual({ lessonId, status: "ready" });
    expect(checkLanguageLesson).toHaveBeenCalledOnce();

    expect(fixLanguageLesson).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        lesson: expect.objectContaining({ summary: DRAFT.summary }),
        model: "openai/gpt-6.1-terra",
        problems: [
          {
            problem: "“grand inava” isn't a word. Fix: Use another form.",
            screen: FIRST_WORD_CHOICE,
            source: "review",
          },
          {
            problem: "This option may be right too. Fix: Use another form.",
            screen: SECOND_CARD,
            source: "review",
          },
        ],
      }),
    );

    const saved = await readLesson(lessonId);

    expect(saved.words[0]?.distractors).toStrictEqual(["the salary", "the fee", "the bill"]);
  });

  it("shows the description the fixed lesson has, not the one its outline promised", async () => {
    vi.mocked(checkLanguageLesson).mockResolvedValue(
      review([{ problem: "The description names a phrase no screen teaches.", screen: null }]),
    );

    fixWith((lesson) => ({ ...lesson, description: "Pergunte o valor do aluguel com educação" }));

    const { lessonId } = await writeLanguageLesson();

    expect(checkLanguageLesson).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ lessonDescription: DRAFT.description }),
    );

    await expect(readLesson(lessonId)).resolves.toMatchObject({
      description: "Pergunte o valor do aluguel com educação",
    });
  });

  it("has the writer spell out a number in a sentence the learner builds from tiles", async () => {
    vi.mocked(checkLanguageLesson).mockResolvedValue(review([]));

    fixWith(() => withDepositOf({ amount: "five hundred", valor: "quinhentos" }));

    const { lessonId, result } = await writeLanguageLesson([
      taskResult(withDepositOf({ amount: "500", valor: "500" }), { model: "openai/gpt-6.1-terra" }),
    ]);

    expect(result).toStrictEqual({ lessonId, status: "ready" });

    expect(fixLanguageLesson).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        problems: expect.arrayContaining([
          expect.objectContaining({
            problem: expect.stringContaining("The deposit is 500 dollars"),
            source: "check",
          }),
        ]),
      }),
    );

    await expect(
      db.query.sentences.findFirst({ where: { sentence: "The deposit is five hundred dollars" } }),
    ).resolves.toBeDefined();
  });

  it("publishes a fix that rewrites the screen but keeps its number in digits", async () => {
    vi.mocked(checkLanguageLesson).mockResolvedValue(review([]));

    fixWith(() => {
      const kept = withDepositOf({ amount: "500", valor: "500" });

      return {
        ...kept,
        sentences: kept.sentences.map((sentence, index) =>
          index === 1 ? { ...sentence, explanation: "“Deposit” é a caução." } : sentence,
        ),
      };
    });

    const { lessonId, result } = await writeLanguageLesson([
      taskResult(withDepositOf({ amount: "500", valor: "500" }), { model: "openai/gpt-6.1-terra" }),
    ]);

    expect(result).toStrictEqual({ lessonId, status: "ready" });
    expect(fixLanguageLesson).toHaveBeenCalledOnce();
    expect(generateLanguageLesson).toHaveBeenCalledOnce();
  });

  it("writes a set-aside lesson again when a staff approval starts its run", async () => {
    vi.mocked(checkLanguageLesson).mockResolvedValue(review([]));

    const { lessonId, result } = await writeLanguageLesson([], { setAside: true });

    expect(result).toStrictEqual({ lessonId, status: "ready" });

    await expect(readLesson(lessonId)).resolves.toMatchObject({
      contentStatus: "completed",
      heldBackDrafts: [],
      setAsideAt: null,
    });
  });

  it("holds the lesson back when its fix comes back without a usable lesson", async () => {
    const flagged = { problem: "The option is right too.", screen: FIRST_WORD_CHOICE };

    vi.mocked(checkLanguageLesson).mockResolvedValue(review([flagged]));
    fixWith((lesson) => ({ ...lesson, words: [] }));

    const { lessonId, result } = await writeLanguageLesson();

    expect(result.status).toBe("heldBack");

    const held = await readLesson(lessonId);

    await expect(
      db.query.lessonQualityDecisions.findMany({ orderBy: { id: "asc" }, where: { lessonId } }),
    ).resolves.toMatchObject([
      { outcome: "passed", phase: "codeCheck" },
      { outcome: "needsFix", phase: "firstReview" },
    ]);

    expect(held.contentStatus).not.toBe("completed");
    expect(held.words).toStrictEqual([]);

    expect(held.heldBackDrafts).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({
          problems: [
            {
              problem: "The option is right too. Fix: Use another form.",
              screen: FIRST_WORD_CHOICE,
            },
          ],
        }),
      ]),
    );
  });

  it("holds a Serbian lesson back when its fix still writes Latin letters", async () => {
    vi.mocked(checkLanguageLesson).mockResolvedValue(review([]));
    fixWith((lesson) => lesson);

    const { lessonId, result } = await writeLanguageLesson([], { targetLanguage: "sr" });

    expect(result.status).toBe("heldBack");

    expect(fixLanguageLesson).toHaveBeenCalledWith(
      expect.objectContaining({
        problems: expect.arrayContaining([expect.objectContaining({ source: "check" })]),
      }),
    );

    const held = await readLesson(lessonId);

    expect(held.contentStatus).not.toBe("completed");
    expect(held.words).toStrictEqual([]);
  });

  it("holds the lesson back when its fix replaces a sentence the recap still quotes", async () => {
    vi.mocked(checkLanguageLesson).mockResolvedValue(
      review([{ problem: "The sentence asks about the wrong thing.", screen: null }]),
    );

    fixWith((lesson) => ({
      ...lesson,
      sentences: lesson.sentences.map((sentence, index) =>
        index === 0 ? { ...sentence, sentence: "How much is the deposit?" } : sentence,
      ),
    }));

    const { lessonId, result } = await writeLanguageLesson();

    expect(result.status).toBe("heldBack");

    const held = await readLesson(lessonId);

    expect(held.contentStatus).not.toBe("completed");
  });

  it("records both first reviews when a language lesson needs a redraft", async () => {
    const flagged = { problem: "The option is right too.", screen: FIRST_WORD_CHOICE };

    vi.mocked(checkLanguageLesson)
      .mockResolvedValueOnce(review([flagged]))
      .mockResolvedValueOnce(review([]));

    fixWith((lesson) => ({ ...lesson, words: [] }));

    const first = taskResult(DRAFT, { model: "openai/gpt-6.1-terra" });
    const second = taskResult(DRAFT, { model: "openai/gpt-6.1-terra" });
    const { lessonId, result } = await writeLanguageLesson([first, second]);

    expect(result.status).toBe("ready");

    await expect(
      db.query.lessonQualityDecisions.findMany({
        orderBy: { id: "asc" },
        where: { lessonId, phase: "firstReview" },
      }),
    ).resolves.toMatchObject([
      { outcome: "needsFix", writerRunId: first.provenance.runId },
      { outcome: "passed", writerRunId: second.provenance.runId },
    ]);
  });
});
