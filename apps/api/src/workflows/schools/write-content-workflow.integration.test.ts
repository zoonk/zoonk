import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { isBatchPending, takeCallTurn } from "@zoonk/ai/batched-call";
import { generateSearchTerms } from "@zoonk/ai/tasks/identity/library-search-terms";
import { solveItems } from "@zoonk/ai/tasks/items/solve-items";
import { writtenPart } from "@zoonk/ai/tasks/language/_test-utils/level-test-bank";
import { generateLevelTestBankPart } from "@zoonk/ai/tasks/language/level-test-bank";
import { planSchoolUnit } from "@zoonk/ai/tasks/schools/plan-school-unit";
import { readAsStudent } from "@zoonk/ai/tasks/schools/read-as-student";
import { reviewSchoolClass } from "@zoonk/ai/tasks/schools/review-school-class";
import { reviewWritingTask } from "@zoonk/ai/tasks/schools/review-writing-task";
import { writeClassQuestions } from "@zoonk/ai/tasks/schools/write-class-questions";
import { writeSchoolClass } from "@zoonk/ai/tasks/schools/write-school-class";
import { writeWritingTask } from "@zoonk/ai/tasks/schools/write-writing-task";
import { claimWriting, readCosts } from "@zoonk/core/library/official-units/claim-writing";
import { type TeachingPlan } from "@zoonk/core/library/official-units/school-unit-contract";
import { getSharedItem, listItemPlans } from "@zoonk/core/schools/library/shared-items";
import { listItemTasks } from "@zoonk/core/schools/library/shared-tasks";
import { db, eq, matching, tables } from "@zoonk/db";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { taskResult } from "@zoonk/testing/task-result";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { makeCurriculum } from "../../../../../packages/core/src/schools/_test-utils/followed-items";
import { readSharedLibrary } from "../../../../../packages/core/src/schools/access/shared-library";
import { loadReadingTexts } from "../../../../../packages/core/src/schools/reading/load-reading-texts";
import {
  readWritingSamples,
  toWrittenTask,
} from "../../../../../packages/core/src/schools/seed/writing-samples";
import { wakeUntilEnded } from "../_test-utils/wake-until-ended";
import { writeContentWorkflow } from "./write-content-workflow";

vi.mock("@zoonk/ai/batched-call", () => ({ isBatchPending: vi.fn(), takeCallTurn: vi.fn() }));
vi.mock("@zoonk/ai/tasks/identity/library-search-terms", () => ({ generateSearchTerms: vi.fn() }));
vi.mock("@zoonk/ai/tasks/items/solve-items", () => ({ solveItems: vi.fn() }));

// copied-on-purpose: these run before every import, so no shared file can hold them.
vi.mock("@zoonk/ai/tasks/language/check-level-test-questions", async (importOriginal) => {
  const { checkLikeTheKeys } = await import("@zoonk/ai/tasks/language/_test-utils/level-test-bank");
  return { ...(await importOriginal<object>()), checkLevelTestQuestions: vi.fn(checkLikeTheKeys) };
});

vi.mock("@zoonk/ai/tasks/language/level-test-bank", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  generateLevelTestBankPart: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/audio/voice-clip-with-model", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  voiceClipWithModel: vi.fn(async () => ({ reason: "No voice in this test", status: "rejected" })),
}));

vi.mock("@zoonk/ai/tasks/schools/plan-school-unit", () => ({ planSchoolUnit: vi.fn() }));
vi.mock("@zoonk/ai/tasks/schools/read-as-student", () => ({ readAsStudent: vi.fn() }));
vi.mock("@zoonk/ai/tasks/schools/review-school-class", () => ({ reviewSchoolClass: vi.fn() }));
vi.mock("@zoonk/ai/tasks/schools/review-writing-task", () => ({ reviewWritingTask: vi.fn() }));
vi.mock("@zoonk/ai/tasks/schools/write-writing-task", () => ({ writeWritingTask: vi.fn() }));
vi.mock("@zoonk/ai/tasks/schools/write-class-questions", () => ({ writeClassQuestions: vi.fn() }));
vi.mock("@zoonk/ai/tasks/schools/write-school-class", () => ({ writeSchoolClass: vi.fn() }));

/** A class the real writer made once, with everything its readers said. */
const recorded: { plans: [TeachingPlan]; unit: { description: string; title: string } } =
  JSON.parse(
    readFileSync(
      new URL("../../../../../packages/core/fixtures/school-units/ef06ma22.json", import.meta.url),
      "utf8",
    ),
  );

const [plan] = recorded.plans;

const AT_HOME = {
  ask: "Qual tem os cantos iguais?",
  do: "Procurem duas caixas em casa e olhem os cantos.",
};

const COST = 0.2;

type Analytics = { analytics?: { schoolId?: string; writingId?: string } };

/** An answer that was paid for, saved the way every call is. */
async function paid<T>({ analytics }: Analytics, data: T) {
  await db
    .insert(tables.aiCalls)
    .values({
      contentScope: "shared",
      contentWritingId: analytics?.writingId,
      costUsd: COST,
      latencyMs: 1,
      model: "test",
      payerOrganizationId: analytics?.schoolId,
      promptVersion: "test",
      provider: "test",
      requestedModel: "test",
      runId: randomUUID(),
      task: "test",
    });

  return { ...taskResult(data), userPrompt: "" };
}

type ClaimedItem = Parameters<typeof claimWriting>[0]["items"][number];

/** One thing to write, on the bill of a school nobody else has. */
async function claimOne({ canWait = false, item }: { canWait?: boolean; item: ClaimedItem }) {
  const organizationId = randomUUID();

  const claim = await claimWriting({
    canWait,
    items: [item],
    payment: { limits: [], organizationId, payer: "contract", subscriptionId: randomUUID() },
  });

  const key = claim.status === "claimed" ? claim.runs[0] : undefined;

  if (!key) {
    throw new Error("Expected a claim");
  }

  return { key, organizationId };
}

async function claimItem(
  pieces: ("classPlan" | "lessons" | "writingTask")[],
  {
    canWait = false,
    language = "pt",
    ...curriculum
  }: { canWait?: boolean; language?: string } & Parameters<typeof makeCurriculum>[0] = {},
) {
  const { itemIds } = await makeCurriculum({ items: 1, place: "BR", ...curriculum });
  const [itemId = ""] = itemIds;

  const { key, organizationId } = await claimOne({
    canWait,
    item: {
      gradeKey: "6",
      itemId,
      language,
      minutes: 50,
      pieces,
      stage: "youngTeens",
      subjectKey: "math",
    },
  });

  const readRows = () =>
    db.query.contentWritings.findMany({ orderBy: { piece: "asc" }, where: { itemId } });

  return { itemId, key, organizationId, readRows };
}

const run = (key: Parameters<typeof writeContentWorkflow>[0]) =>
  start(writeContentWorkflow, [key]).then(({ returnValue }) => returnValue);

const PARTS = plan.parts.map(({ asks, inClass, lesson }) => ({ asks, inClass, lesson }));

describe("writing what a school asked for", () => {
  beforeEach(() => {
    // A batch is sent on its first turn, and the task runs on the one that reads it.
    vi.mocked(takeCallTurn)
      .mockReset()
      .mockImplementation(async ({ ask, turn }) =>
        turn === "start" ? { batchId: "batch" } : { answer: await ask() },
      );

    vi.mocked(isBatchPending).mockReset().mockResolvedValueOnce(true).mockResolvedValue(false);

    vi.mocked(generateSearchTerms).mockImplementation(async ({ subjects }) =>
      taskResult({ subjects: subjects.map(() => ({ terms: [randomUUID()] })) }),
    );

    vi.mocked(planSchoolUnit)
      .mockReset()
      .mockImplementation(
        (input) =>
          paid(input, {
            ...recorded.unit,
            items: [{ code: "0", parts: PARTS, skills: [`Traçar paralelas ${randomUUID()}`] }],
            lessons: [1, 2].map((number) => ({
              canDo: "Traçar retas",
              description: "Retas",
              minutes: 5,
              skills: [],
              title: `Lição ${number}`,
            })),
            sources: [],
          }) as never,
      );

    vi.mocked(writeSchoolClass)
      .mockReset()
      .mockImplementation((input) => paid(input, { ...plan.plan, atHome: AT_HOME }) as never);

    vi.mocked(writeClassQuestions)
      .mockReset()
      .mockImplementation(
        (input) => paid(input, { check: plan.check, worksheet: plan.worksheet }) as never,
      );

    vi.mocked(reviewSchoolClass)
      .mockReset()
      .mockImplementation(
        (input) =>
          paid(input, {
            parts: PARTS.map((_, index) => ({
              evidence: "Step 2",
              isTaught: true,
              part: index + 1,
            })),
            problems: [],
            solved: [],
          }) as never,
      );

    vi.mocked(readAsStudent)
      .mockReset()
      .mockImplementation((input) => paid(input, { problems: [] }) as never);

    vi.mocked(solveItems)
      .mockReset()
      .mockImplementation(
        (input) =>
          paid(input, {
            solutions: input.items.map((item) => ({
              format: "multipleChoice",
              picks:
                "options" in item
                  ? item.options.flatMap((option, index) =>
                      "isCorrect" in option && option.isCorrect ? [index] : [],
                    )
                  : [],
              work: "",
            })),
          }) as never,
      );
  });

  it("goes on from what a dead run paid for, and counts it once", async () => {
    const { itemId, key, organizationId, readRows } = await claimItem(["classPlan"]);

    // It dies after the class was written and before its questions.
    vi.mocked(writeClassQuestions).mockRejectedValue(new Error("No answer"));

    await expect(run(key)).rejects.toThrow("No answer");
    await expect(listItemPlans(itemId)).resolves.toStrictEqual([]);

    await expect(readRows()).resolves.toMatchObject([{ state: "writing", tries: 1 }]);

    vi.mocked(writeClassQuestions).mockImplementation(
      (input) => paid(input, { check: plan.check, worksheet: plan.worksheet }) as never,
    );

    await run(key);

    expect(planSchoolUnit).toHaveBeenCalledOnce();
    expect(writeSchoolClass).toHaveBeenCalledOnce();

    await expect(listItemPlans(itemId)).resolves.toMatchObject([
      {
        content: { atHome: AT_HOME, plan: { title: plan.plan.title } },
        language: "pt",
        version: 1,
      },
    ]);

    // The unit, the class, its questions, the teacher, the student and the solver.
    const [row] = await readRows();

    expect(row).toMatchObject({ state: "written", tries: 2 });
    expect(Object.keys(row?.saved ?? {}).toSorted()).toStrictEqual(["skills", "unit"]);

    await expect(
      db.$count(tables.aiCalls, eq(tables.aiCalls.payerOrganizationId, organizationId)),
    ).resolves.toBe(6);

    // Nothing is left for a third.
    await run(key);

    expect(reviewSchoolClass).toHaveBeenCalledOnce();
  });

  it("writes a class nobody needs this week in batches, and stays awake while they wait", async () => {
    const { itemId, key, readRows } = await claimItem(["classPlan"], { canWait: true });
    const [before] = await readRows();

    const waiting = await start(writeContentWorkflow, [key]);
    await wakeUntilEnded(waiting);
    await waiting.returnValue;

    const turns = vi.mocked(takeCallTurn).mock.calls.map(([{ key: whose, turn }]) => [whose, turn]);

    expect(turns).toStrictEqual([
      [before?.id, "start"],
      [before?.id, { batchId: "batch" }],
      [before?.id, "start"],
      [before?.id, { batchId: "batch" }],
    ]);

    expect(writeSchoolClass).toHaveBeenCalledOnce();
    expect(isBatchPending).toHaveBeenCalledTimes(3);
    await expect(listItemPlans(itemId)).resolves.toHaveLength(1);
  });

  it("writes for a country nobody has heard of, from a text no screen may show", async () => {
    const { itemId, key } = await claimItem(["classPlan"], { place: "ZZ", textUse: "own-words" });
    await run(key);

    // The writer reads what's asked and where, and a school reads our own words for it.
    expect(writeSchoolClass).toHaveBeenCalledWith(
      expect.objectContaining({
        country: "ZZ",
        item: expect.objectContaining({ text: "What item 1 asks" }),
      }),
    );

    await expect(listItemPlans(itemId)).resolves.toHaveLength(1);
    await expect(getSharedItem(itemId)).resolves.toMatchObject({ text: null, title: "Item 1" });
  });

  it("writes something to write from what a model answered, with an author's words from our library", async () => {
    await loadReadingTexts();
    const samples = await readWritingSamples();

    vi.mocked(reviewWritingTask)
      .mockReset()
      .mockImplementation(
        (input) =>
          paid(input, { evidence: "The request", isAsked: true, problems: [], tried: "" }) as never,
      );

    for (const sample of samples) {
      vi.mocked(writeWritingTask)
        .mockReset()
        .mockImplementation(
          (input) => paid(input, toWrittenTask({ sample, shelf: input.shelf })) as never,
        );

      // oxlint-disable-next-line no-await-in-loop -- Each has an answer of its own from the one mock.
      const { itemId, key, readRows } = await claimItem(["writingTask"], {
        isWriting: true,
        language: sample.language,
      });

      // oxlint-disable-next-line no-await-in-loop -- See above.
      await run(key);

      // oxlint-disable-next-line no-await-in-loop -- See above.
      const [task] = await listItemTasks(itemId);
      const { kind, request, texts, title } = sample.written;

      expect(task).toMatchObject({
        content: { kind, request, texts: texts.map((text) => ({ title: text.title })), title },
        language: sample.language,
      });

      // oxlint-disable-next-line no-await-in-loop -- See above.
      await expect(readRows()).resolves.toMatchObject([
        { piece: "writingTask", state: "written", tries: 1 },
      ]);
    }

    const [brazil] = samples;
    const [, shelved] = brazil?.written.texts ?? [];

    expect(shelved).toStrictEqual({ from: "shelf", title: "A coruja e a águia" });
    // Nobody needs the unit for it, nor its lessons or its class.
    expect(planSchoolUnit).not.toHaveBeenCalled();
    expect(readAsStudent).toHaveBeenCalledTimes(2);
  });

  it("holds back something to write that lets students skip what the item asks", async () => {
    const [sample] = await readWritingSamples();

    if (!sample) {
      throw new Error("Expected something to write");
    }

    vi.mocked(writeWritingTask)
      .mockReset()
      .mockImplementation(
        (input) => paid(input, toWrittenTask({ sample, shelf: input.shelf })) as never,
      );

    vi.mocked(reviewWritingTask)
      .mockReset()
      .mockImplementation(
        (input) =>
          paid(input, {
            evidence: "Nobody has to make anybody speak.",
            isAsked: false,
            problems: [],
            tried: "",
          }) as never,
      );

    const { itemId, key, readRows } = await claimItem(["writingTask"], { isWriting: true });
    await run(key);

    await expect(listItemTasks(itemId)).resolves.toStrictEqual([]);
    await expect(readRows()).resolves.toMatchObject([{ state: "stopped" }]);

    // The first, and the two rewrites a class gets too.
    expect(writeWritingTask).toHaveBeenCalledTimes(3);
  });

  it("gives schools the lessons before the class is written, by what each was proven to teach", async () => {
    const { itemId, key, readRows } = await claimItem(["classPlan", "lessons"]);
    const parts = plan.parts.map(({ asks }) => ({ asks, code: "0" }));

    const lessons = await Promise.all(
      parts.map(async (part, index) => {
        const curriculum = {
          items: [{ code: "0", examples: null, explanation: null, text: "" }],
          parts: [part],
        };

        const lesson = await libraryLessonFixture({
          contentStatus: "completed",
          language: "pt",
          spec: {
            canDo: "",
            curriculum: {
              ...curriculum,
              coverage: [],
              verdicts: [{ isTaught: true, model: "reader", part: 0 }],
            },
            description: "",
            estimatedMinutes: 5,
            screens: [
              { activityTemplate: null, brief: "", kind: "explanation", skills: [], visual: null },
            ],
            skills: [
              { description: "", example: "", hard: false, name: "", topic: "", useCase: "" },
            ],
            title: "",
          },
          stage: "youngTeens",
        });

        return { curriculum, lessonId: lesson.id, skillIds: [], title: `Lição ${index + 1}` };
      }),
    );

    const course = await courseFixture({ language: "pt", stage: "youngTeens" });

    await db
      .update(tables.contentWritings)
      .set({ saved: { placed: { courseId: course.id, lessons } } })
      .where(matching.contentWritings({ itemId, piece: "lessons" }));

    vi.mocked(writeClassQuestions).mockRejectedValue(new Error("No answer"));

    await expect(run(key)).rejects.toThrow("No answer");

    const links = await readSharedLibrary((client) =>
      client.query.curriculumItemLessons.findMany({
        columns: { lessonId: true, parts: true },
        orderBy: { lessonId: "asc" },
        where: { itemId, schoolId: SHARED_LIBRARY },
      }),
    );

    expect(links).toStrictEqual(
      lessons
        .map(({ lessonId }, index) => ({ lessonId, parts: [parts[index]?.asks] }))
        .toSorted((a, b) => a.lessonId.localeCompare(b.lessonId)),
    );

    await expect(readRows()).resolves.toMatchObject([
      { piece: "classPlan", state: "writing" },
      { piece: "lessons", state: "written" },
    ]);
  });

  it("writes the questions of a language's check with the app's own writer, on the bill of the school that asked", async () => {
    const pair = { language: `x${randomUUID().slice(0, 8)}`, targetLanguage: "ja" };

    vi.mocked(generateLevelTestBankPart).mockImplementation(async ({ analytics, level, part }) => {
      await paid({ analytics }, null);
      return writtenPart({ level, part, passage: pair.language });
    });

    const { key, organizationId } = await claimOne({
      item: {
        gradeKey: "7",
        itemId: randomUUID(),
        language: pair.language,
        minutes: 0,
        pieces: ["levelTest"],
        stage: null,
        subjectKey: pair.targetLanguage,
      },
    });

    const started = await start(writeContentWorkflow, [key]);
    await wakeUntilEnded(started);

    const rows = await db.query.contentWritings.findMany({ where: { itemId: key.itemId } });
    const bank = await db.query.languageLevelTests.findFirst({ where: pair });
    const costs = await readCosts(rows);
    const calls = vi.mocked(generateLevelTestBankPart).mock.calls.length;

    expect(rows).toMatchObject([{ organizationId, state: "written" }]);
    expect(bank?.content).toMatchObject({ questions: expect.any(Array) });
    expect(calls).toBe(42);
    expect(costs.get(rows[0]?.id ?? "")).toBeCloseTo(calls * COST);
  });
});
