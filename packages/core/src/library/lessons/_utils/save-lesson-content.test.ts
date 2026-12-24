import { randomUUID } from "node:crypto";
import { countRows, found, prisma, queryRows, sql } from "@zoonk/db";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { DETECTOR_SCAN_PLOT } from "@zoonk/testing/fixtures/plot-visuals";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { waitForBlockedStatement } from "../../../_test-utils/learner-lock";
import { mockSession } from "../../../_test-utils/mock-session";
import { loadCheckpointCandidates } from "../../../checkpoints/_utils/checkpoint-candidates";
import { lessonRunFixture } from "../../../lesson-player/_test-utils/lesson-run-fixture";
import { checkLessonStep } from "../../../lesson-player/check-lesson-step";
import { loadPracticeItems } from "../../../sessions/_utils/load-practice";
import { answerStudyQuestion } from "../../../sessions/answer-study-question";
import { finishStudyBlock } from "../../../sessions/finish-study-block";
import { completeLessonContent } from "../../generation/lesson-generation-state";
import { parseItemContent } from "../../items/item-content";
import { LIBRARY_BANK } from "../../items/question-bank";
import { drawnScreen, writtenTemperatureLesson } from "../../quality/_test-utils/written-lessons";
import { toStepContent } from "../../steps/written-screens";
import {
  type LessonScreenToSave,
  publishStagedLessonVersion,
  saveLessonContent,
  stageLessonVersion,
} from "./save-lesson-content";

const content = {
  basis: null,
  options: [
    { id: "right", isCorrect: true, reason: "Two halves make a whole.", text: "2" },
    { id: "wrong", isCorrect: false, reason: "A whole contains two halves.", text: "3" },
  ],
  question: "How many halves make a whole?",
};

function screen(skillId: string | null = null): LessonScreenToSave {
  return {
    content,
    kind: "check",
    mathItem: null,
    provenance: {
      generatedAt: new Date(),
      model: "test/fixture",
      promptVersion: "test-v1",
      runId: randomUUID(),
      sources: [],
    },
    skillId,
  };
}

function numericScreen(skillId: string, question?: string): LessonScreenToSave {
  const written = writtenTemperatureLesson().screens[3];

  if (written?.kind !== "mathCheck") {
    throw new Error("Expected a numeric screen");
  }

  const converted = toStepContent(
    drawnScreen({ ...written, question: question ?? written.question }),
    { allowImage: false, language: "en" },
  );

  if (!converted.ok) {
    throw new Error("Expected a valid numeric screen");
  }

  return { ...screen(skillId), ...converted };
}

async function listAskable({ skillId, userId }: { skillId: string; userId: string }) {
  const [checkpoint, practice] = await Promise.all([
    loadCheckpointCandidates({
      bank: LIBRARY_BANK,
      examBlueprintId: null,
      skillIds: [skillId],
      userId,
    }),
    loadPracticeItems({
      bank: LIBRARY_BANK,
      difficultyBias: "standard",
      everySkill: true,
      examBlueprintId: null,
      excludeItemIds: new Set(),
      field: null,
      maxMinutes: 45,
      now: new Date(),
      picks: [1],
      skillIds: [skillId],
      typed: true,
      userId,
    }),
  ]);

  return {
    checkpoint: checkpoint.map((item) => item.id),
    practice: practice.map((item) => item.itemId),
  };
}

async function claimedLesson() {
  const workflowRunId = randomUUID();

  const [lesson, skill] = await Promise.all([
    libraryLessonFixture({ contentRunId: workflowRunId, contentStatus: "running" }),
    skillFixture(),
  ]);

  await lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id });
  return { lesson, skill, workflowRunId };
}

async function saveReadyLesson(input: Parameters<typeof saveLessonContent>[0]) {
  await saveLessonContent(input);
  await completeLessonContent(input);
}

describe(saveLessonContent, () => {
  it("counts each missing runner once per lesson across duplicate saves without retaining arbitrary tags", async () => {
    const { lesson, skill, workflowRunId } = await claimedLesson();
    const before = await prisma.orm.public.CodeLanguageDemand.all();

    const screens = ["CLJ", "clojure", "zig", "py", "sql", "lisp", "person@example.invalid"].map(
      (tag) => ({
        ...screen(skill.id),
        content: { ...content, context: [`~~~${tag}`, "example", "~~~"].join("\n") },
      }),
    );

    const input = {
      language: "en",
      lessonId: lesson.id,
      screens,
      summary: { ideas: [], shape: "hub" as const },
      workflowRunId,
    };

    await saveLessonContent(input);
    await saveLessonContent(input);

    const after = await prisma.orm.public.CodeLanguageDemand.orderBy((row) =>
      row.language.asc(),
    ).all();

    expect(
      after.filter(
        (row) =>
          !before.some((old) => old.language === row.language && old.lessons === row.lessons),
      ),
    ).toStrictEqual(
      ["Clojure", "Zig"].map((language) => ({
        language,
        lessons: (before.find((row) => row.language === language)?.lessons ?? 0) + 1,
      })),
    );
  });

  it("banks a standalone check and records its lesson answer against the item", async () => {
    const [{ lesson, skill, workflowRunId }, user] = await Promise.all([
      claimedLesson(),
      userFixture(),
    ]);

    await saveReadyLesson({
      language: "en",
      lessonId: lesson.id,
      screens: [{ ...screen(skill.id), standsAlone: true }],
      summary: { ideas: [], shape: "hub" },
      workflowRunId,
    });

    const step = await prisma.orm.public.Step.where({ lessonId: lesson.id })
      .include("item")
      .firstOrThrow();

    expect(step.item).toMatchObject({
      content: { question: content.question, select: 1 },
      format: "multipleChoice",
    });

    mockSession(user.id);
    const run = await lessonRunFixture({ lessonId: lesson.id, userId: user.id });

    await checkLessonStep({
      input: {
        answer: { kind: "check", optionId: "right" },
        durationMs: 8000,
        runId: run.id,
        timeZone: "UTC",
      },
      stepId: step.id,
    });

    await expect(
      prisma.orm.public.Attempt.where({ stepId: step.id, userId: user.id }).firstOrThrow(),
    ).resolves.toMatchObject({ fromLesson: true, isCorrect: true, itemId: step.itemId });
  });

  it("keeps non-standalone and pictured checks out of the bank", async () => {
    const { lesson, skill, workflowRunId } = await claimedLesson();
    const picture = { alt: "Two matching rectangles.", prompt: "Two rectangles on a grid." };

    await saveReadyLesson({
      language: "en",
      lessonId: lesson.id,
      screens: [
        { ...screen(skill.id), standsAlone: false },
        { ...screen(skill.id), content: { ...content, image: picture }, standsAlone: true },
        {
          ...screen(skill.id),
          content: {
            ...content,
            options: content.options.map((option) => ({ ...option, picture })),
          },
          standsAlone: true,
        },
      ],
      summary: { ideas: [], shape: "hub" },
      workflowRunId,
    });

    const steps = await prisma.orm.public.Step.where({ lessonId: lesson.id }).all();

    expect(steps.map(({ itemId }) => itemId)).toStrictEqual([null, null, null]);
  });

  it("only banks checks on a skill with the lesson's owner", async () => {
    const [user, { lesson, workflowRunId }] = await Promise.all([userFixture(), claimedLesson()]);
    const skill = await skillFixture({ ownerId: user.id, visibility: "private" });
    await lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id });

    await saveReadyLesson({
      language: "en",
      lessonId: lesson.id,
      screens: [{ ...screen(skill.id), standsAlone: true }],
      summary: { ideas: [], shape: "hub" },
      workflowRunId,
    });

    await expect(
      prisma.orm.public.Step.where({ lessonId: lesson.id }).firstOrThrow(),
    ).resolves.toMatchObject({ itemId: null, skillId: skill.id });
  });

  it("keeps a private lesson's numeric check out of its public skill's bank", async () => {
    const { lesson, skill, workflowRunId } = await claimedLesson();
    const user = await userFixture();

    await found(
      prisma.orm.public.Lesson.where({ id: lesson.id }).updateAll({
        ownerId: user.id,
        visibility: "private",
      }),
    );

    await saveReadyLesson({
      language: "en",
      lessonId: lesson.id,
      screens: [numericScreen(skill.id)],
      summary: { ideas: [], shape: "hub" },
      workflowRunId,
    });

    await expect(
      prisma.orm.public.Step.where({ lessonId: lesson.id }).firstOrThrow(),
    ).resolves.toMatchObject({ itemId: null, skillId: skill.id });

    await expect(countRows(prisma.orm.public.Item.where({ skillId: skill.id }))).resolves.toBe(0);
  });

  it("keeps the bank item's option indexes when re-saving and replaces it when the key changes", async () => {
    const { lesson, skill, workflowRunId } = await claimedLesson();
    const selected = { ...screen(skill.id), standsAlone: true };

    const input = {
      language: "en",
      lessonId: lesson.id,
      screens: [selected],
      summary: { ideas: [], shape: "hub" as const },
      workflowRunId,
    };

    const current = () =>
      prisma.orm.public.Step.where({ lessonId: lesson.id, retiredAt: null, staged: false })
        .include("item")
        .firstOrThrow();

    await saveLessonContent(input);
    const first = await current();

    if (!first.item) {
      throw new Error("Expected a bank item");
    }

    const shuffled = content.options
      .toReversed()
      .map((option) => ({ ...option, reason: `Revised: ${option.reason}` }));

    await saveLessonContent({
      ...input,
      screens: [{ ...selected, content: { ...content, options: shuffled } }],
    });

    const second = await current();
    const stored = second.item && parseItemContent(second.item);
    const original = parseItemContent(first.item);

    if (stored?.format !== "multipleChoice" || original.format !== "multipleChoice") {
      throw new Error("Expected multiple-choice items");
    }

    expect(second.itemId).toBe(first.item.id);

    expect(stored.content.options).toStrictEqual(
      original.content.options.map((option) => ({
        ...option,
        reason: `Revised: ${option.reason}`,
      })),
    );

    await saveLessonContent({
      ...input,
      screens: [
        {
          ...selected,
          content: {
            ...content,
            options: shuffled.map((option) => ({ ...option, isCorrect: !option.isCorrect })),
          },
        },
      ],
    });

    const replaced = await current();

    expect(replaced.item).toMatchObject({ format: "multipleChoice" });
    expect(replaced.itemId).not.toBe(first.item.id);

    await expect(
      prisma.orm.public.Item.where({ id: first.item.id }).firstOrThrow(),
    ).resolves.toMatchObject({ retiredAt: expect.any(Date) });
  });

  it("banks a staged check only after its version is published", async () => {
    const { lesson, skill, workflowRunId } = await claimedLesson();

    const input = {
      language: "en",
      lessonId: lesson.id,
      screens: [screen(skill.id)],
      summary: { ideas: [], shape: "hub" as const },
      workflowRunId,
    };

    await saveReadyLesson(input);

    const version = await stageLessonVersion({
      ...input,
      replaces: 1,
      screens: [{ ...screen(skill.id), standsAlone: true }],
    });

    expect(version).toBe(2);

    await expect(
      prisma.orm.public.Step.where({ lessonId: lesson.id, version: 2 }).firstOrThrow(),
    ).resolves.toMatchObject({
      itemId: null,
      staged: true,
      stagedItem: { format: "multipleChoice" },
    });

    await publishStagedLessonVersion({ lessonId: lesson.id, version: 2 });

    await expect(
      prisma.orm.public.Step.where({ lessonId: lesson.id, version: 2 })
        .include("item")
        .firstOrThrow(),
    ).resolves.toMatchObject({
      item: { format: "multipleChoice" },
      staged: false,
      stagedItem: null,
    });
  });

  it("publishes a staged check whose visual was drawn from a table, keeping its source in the bank", async () => {
    const { lesson, skill, workflowRunId } = await claimedLesson();

    const sourcedChart = {
      axisStart: null,
      categories: ["Norte", "Sul"],
      categoryLabel: "Region",
      chart: "bar" as const,
      drawnFrom: { observations: [["north", "south"]], sourceHash: "hash", table: "literacy" },
      kind: "chart" as const,
      series: [{ name: "Literacy rate", values: [91.8, 96.9] }],
      source: "IBGE, Censo Demográfico 2022",
      sourceUrl: "https://sidra.ibge.gov.br/tabela/10091",
      title: "Literacy rate by region, 2022",
      unit: "%",
      valueLabel: "Literacy rate",
    };

    const drawnCheck = (visual: object): LessonScreenToSave => ({
      ...screen(skill.id),
      content: { ...content, visual },
      standsAlone: true,
    });

    const input = {
      language: "en",
      lessonId: lesson.id,
      screens: [screen(skill.id)],
      summary: { ideas: [], shape: "hub" as const },
      workflowRunId,
    };

    await saveReadyLesson(input);

    const version = await stageLessonVersion({
      ...input,
      replaces: 1,
      screens: [drawnCheck(sourcedChart), drawnCheck(DETECTOR_SCAN_PLOT)],
    });

    await expect(
      publishStagedLessonVersion({ lessonId: lesson.id, version: version ?? 0 }),
    ).resolves.toBe(2);

    const steps = await prisma.orm.public.Step.where({ lessonId: lesson.id, version: 2 })
      .orderBy((row) => row.position.asc())
      .include("item")
      .all();

    expect(steps.map(({ item }) => item && parseItemContent(item).content)).toMatchObject([
      { visual: { drawnFrom: sourcedChart.drawnFrom, sourceUrl: sourcedChart.sourceUrl } },
      { visual: { kind: "plot", title: DETECTOR_SCAN_PLOT.title } },
    ]);
  });

  it("keeps the surviving identity of a screen skill merged while its writer was running", async () => {
    const { lesson, workflowRunId } = await claimedLesson();
    const [survivor, duplicate] = await Promise.all([skillFixture(), skillFixture()]);

    await Promise.all([
      lessonSkillFixture({ lessonId: lesson.id, skillId: survivor.id }),
      found(
        prisma.orm.public.Skill.where({ id: duplicate.id }).updateAll({
          mergedIntoId: survivor.id,
        }),
      ),
    ]);

    await saveLessonContent({
      language: "en",
      lessonId: lesson.id,
      screens: [screen(duplicate.id)],
      summary: { ideas: [], shape: "hub" },
      workflowRunId,
    });

    await expect(
      prisma.orm.public.Step.where({ lessonId: lesson.id }).firstOrThrow(),
    ).resolves.toMatchObject({ skillId: survivor.id });
  });

  it("stores screens on the skill a merge moved the lesson to while the write waited", async () => {
    const { lesson, skill: duplicate, workflowRunId } = await claimedLesson();
    const survivor = await skillFixture();
    const written = writtenTemperatureLesson().screens[3];

    const converted =
      written && toStepContent(drawnScreen(written), { allowImage: false, language: "en" });

    if (!converted?.ok) {
      throw new Error("Expected a valid numeric screen");
    }

    const held = Promise.withResolvers<number>();
    const released = Promise.withResolvers<null>();

    const merge = prisma.transaction(async (tx) => {
      await queryRows(
        sql`SELECT id FROM skills WHERE id = ${duplicate.id}::uuid FOR UPDATE`,
        {},
        tx,
      );

      const [backend] = await queryRows(
        sql`SELECT pg_backend_pid() AS pid`,
        { pid: "pg/int4@1" },
        tx,
      );

      held.resolve(backend?.pid ?? 0);
      await released.promise;

      await tx.orm.public.LessonSkill.where({
        lessonId: lesson.id,
        skillId: duplicate.id,
      }).deleteAndCount();

      await tx.orm.public.LessonSkill.create({ lessonId: lesson.id, skillId: survivor.id });

      await found(
        tx.orm.public.Skill.where({ id: duplicate.id }).updateAll({ mergedIntoId: survivor.id }),
      );
    });

    merge.catch((error: unknown) => held.reject(error));
    const pid = await held.promise;

    const writing = saveLessonContent({
      language: "en",
      lessonId: lesson.id,
      screens: [{ ...screen(), ...converted, skillId: duplicate.id }],
      summary: { ideas: [], shape: "hub" },
      workflowRunId,
    });

    try {
      await waitForBlockedStatement(pid, /FROM skills[\s\S]*FOR KEY SHARE/u);
    } finally {
      released.resolve(null);
      await merge;
    }

    await writing;

    await expect(
      prisma.orm.public.Step.where({ lessonId: lesson.id }).include("item").firstOrThrow(),
    ).resolves.toMatchObject({ item: { skillId: survivor.id }, skillId: survivor.id });
  });

  it("repairs missing and unrelated question skills before publishing, preserving a valid skill", async () => {
    const { lesson, skill, workflowRunId } = await claimedLesson();
    const [second, unrelated] = await Promise.all([skillFixture(), skillFixture()]);
    await lessonSkillFixture({ lessonId: lesson.id, skillId: second.id });

    await saveLessonContent({
      language: "en",
      lessonId: lesson.id,
      screens: [screen(), screen(unrelated.id), screen(second.id)],
      summary: { ideas: [{ text: "A whole contains two halves." }], shape: "hub" },
      workflowRunId,
    });

    const steps = await prisma.orm.public.Step.where({ lessonId: lesson.id })
      .orderBy((row) => row.position.asc())
      .all();

    expect(steps.map((step) => step.skillId)).toStrictEqual([skill.id, skill.id, second.id]);
  });

  it("rolls back publishing an answerable lesson without any linked skill", async () => {
    const workflowRunId = randomUUID();

    const lesson = await libraryLessonFixture({
      contentRunId: workflowRunId,
      contentStatus: "running",
    });

    await expect(
      saveLessonContent({
        language: "en",
        lessonId: lesson.id,
        screens: [screen()],
        summary: { ideas: [], shape: "hub" },
        workflowRunId,
      }),
    ).rejects.toThrow("no linked skill");

    await expect(countRows(prisma.orm.public.Step.where({ lessonId: lesson.id }))).resolves.toBe(0);

    await expect(
      prisma.orm.public.Lesson.where({ id: lesson.id }).firstOrThrow(),
    ).resolves.toMatchObject({ contentStatus: "running" });
  });

  it("keeps a staged version's numeric questions out of practice and checkpoints until it's published", async () => {
    const [{ lesson, skill, workflowRunId }, user] = await Promise.all([
      claimedLesson(),
      userFixture(),
    ]);

    await saveReadyLesson({
      language: "en",
      lessonId: lesson.id,
      screens: [screen(skill.id)],
      summary: { ideas: [], shape: "hub" },
      workflowRunId,
    });

    const version = await stageLessonVersion({
      language: "en",
      lessonId: lesson.id,
      replaces: 1,
      screens: [numericScreen(skill.id)],
      summary: { ideas: [], shape: "hub" },
    });

    const askable = { skillId: skill.id, userId: user.id };

    await expect(listAskable(askable)).resolves.toStrictEqual({ checkpoint: [], practice: [] });

    await publishStagedLessonVersion({ lessonId: lesson.id, version: version ?? 0 });

    const step = await prisma.orm.public.Step.where({
      lessonId: lesson.id,
      version: version ?? 0,
    }).firstOrThrow();

    expect(step.itemId).not.toBeNull();

    await expect(listAskable(askable)).resolves.toStrictEqual({
      checkpoint: [step.itemId],
      practice: [step.itemId],
    });
  });

  it("asks only the fixed question in practice and checkpoints once a fix that changes it is published", async () => {
    const [{ lesson, skill, workflowRunId }, user] = await Promise.all([
      claimedLesson(),
      userFixture(),
    ]);

    await saveReadyLesson({
      language: "en",
      lessonId: lesson.id,
      screens: [
        numericScreen(
          skill.id,
          "At 6 am it was {start} °C. By noon it cooled down {rise} degrees. What's the temperature now?",
        ),
      ],
      summary: { ideas: [], shape: "hub" },
      workflowRunId,
    });

    const version = await stageLessonVersion({
      language: "en",
      lessonId: lesson.id,
      replaces: 1,
      screens: [numericScreen(skill.id)],
      summary: { ideas: [], shape: "hub" },
    });

    await publishStagedLessonVersion({ lessonId: lesson.id, version: version ?? 0 });

    const fixed = await prisma.orm.public.Step.where({
      lessonId: lesson.id,
      version: version ?? 0,
    }).firstOrThrow();

    await expect(listAskable({ skillId: skill.id, userId: user.id })).resolves.toStrictEqual({
      checkpoint: [fixed.itemId],
      practice: [fixed.itemId],
    });
  });

  it("lets a learner finish a practice block they answered after a fix retires its question", async () => {
    const [{ lesson, skill, workflowRunId }, user] = await Promise.all([
      claimedLesson(),
      userFixture(),
    ]);

    await saveReadyLesson({
      language: "en",
      lessonId: lesson.id,
      screens: [numericScreen(skill.id, "Fix me: {start} °C and {rise} more?")],
      summary: { ideas: [], shape: "hub" },
      workflowRunId,
    });

    const old = await prisma.orm.public.Step.where({ lessonId: lesson.id }).firstOrThrow();
    const itemId = old.itemId ?? "";
    mockSession(user.id);
    const session = await studySessionFixture({ userId: user.id });

    const block = await studySessionBlockFixture({
      kind: "practice",
      payload: { itemIds: [itemId] },
      sessionId: session.id,
      startedAt: new Date(),
      status: "active",
    });

    const ids = { blockId: block.id, sessionId: session.id };

    await expect(
      answerStudyQuestion({
        ...ids,
        input: { answer: { number: 0 }, durationMs: 8000, itemId, timeZone: "UTC" },
      }),
    ).resolves.toMatchObject({ status: "ready" });

    const version = await stageLessonVersion({
      language: "en",
      lessonId: lesson.id,
      replaces: 1,
      screens: [numericScreen(skill.id)],
      summary: { ideas: [], shape: "hub" },
    });

    await publishStagedLessonVersion({ lessonId: lesson.id, version: version ?? 0 });

    await expect(finishStudyBlock({ ...ids, input: { timeZone: "UTC" } })).resolves.toMatchObject({
      status: "ready",
    });
  });

  it("keeps one bank question when a retried save writes the same screens again", async () => {
    const { lesson, skill, workflowRunId } = await claimedLesson();

    const save = () =>
      saveLessonContent({
        language: "en",
        lessonId: lesson.id,
        screens: [numericScreen(skill.id)],
        summary: { ideas: [], shape: "hub" },
        workflowRunId,
      });

    await save();
    await save();

    const current = await prisma.orm.public.Step.where({
      lessonId: lesson.id,
      retiredAt: null,
    }).firstOrThrow();

    await expect(
      prisma.orm.public.Item.where({ retiredAt: null, skillId: skill.id }).select("id").all(),
    ).resolves.toStrictEqual([{ id: current.itemId }]);
  });

  it("keeps a question a new version leaves unchanged on its item, so answers and mistakes stay with it", async () => {
    const { lesson, skill, workflowRunId } = await claimedLesson();

    await saveReadyLesson({
      language: "en",
      lessonId: lesson.id,
      screens: [screen(skill.id), numericScreen(skill.id)],
      summary: { ideas: [], shape: "hub" },
      workflowRunId,
    });

    const first = await prisma.orm.public.Step.where({
      lessonId: lesson.id,
      position: 1,
      version: 1,
    }).firstOrThrow();

    const fixedScreen = {
      ...screen(skill.id),
      content: { ...content, question: "Halves in one?" },
    };

    const version = await stageLessonVersion({
      language: "en",
      lessonId: lesson.id,
      replaces: 1,
      screens: [fixedScreen, numericScreen(skill.id)],
      summary: { ideas: [], shape: "hub" },
    });

    await publishStagedLessonVersion({ lessonId: lesson.id, version: version ?? 0 });

    await expect(
      prisma.orm.public.Step.where({
        lessonId: lesson.id,
        position: 1,
        version: version ?? 0,
      }).firstOrThrow(),
    ).resolves.toMatchObject({ itemId: first.itemId });

    await expect(
      prisma.orm.public.Item.where({ retiredAt: null, skillId: skill.id }).select("id").all(),
    ).resolves.toStrictEqual([{ id: first.itemId }]);
  });

  it("publishes a staged question while a newer fix is staged at once, without a deadlock", async () => {
    const { lesson, skill, workflowRunId } = await claimedLesson();

    await saveReadyLesson({
      language: "en",
      lessonId: lesson.id,
      screens: [screen(skill.id)],
      summary: { ideas: [], shape: "hub" },
      workflowRunId,
    });

    const stage = () =>
      stageLessonVersion({
        language: "en",
        lessonId: lesson.id,
        replaces: 1,
        screens: [numericScreen(skill.id)],
        summary: { ideas: [], shape: "hub" },
      });

    const version = await stage();
    const held = Promise.withResolvers<number>();
    const released = Promise.withResolvers<null>();

    const holder = prisma.transaction(async (tx) => {
      await queryRows(
        sql`SELECT id FROM library_lessons WHERE id = ${lesson.id}::uuid FOR SHARE`,
        {},
        tx,
      );

      const [backend] = await queryRows(
        sql`SELECT pg_backend_pid() AS pid`,
        { pid: "pg/int4@1" },
        tx,
      );

      held.resolve(backend?.pid ?? 0);
      await released.promise;
    });

    holder.catch((error: unknown) => held.reject(error));
    const pid = await held.promise;
    const publishing = publishStagedLessonVersion({ lessonId: lesson.id, version: version ?? 0 });
    let staging: ReturnType<typeof stage> = Promise.resolve(null);

    try {
      await waitForBlockedStatement(pid, /FOR NO KEY UPDATE/u);
      staging = stage();
      await waitForBlockedStatement(pid, /FOR NO KEY UPDATE/u, 2);
    } finally {
      released.resolve(null);
      await holder;
    }

    const settled = await Promise.allSettled([publishing, staging]);

    expect(settled.map((result) => result.status)).toStrictEqual(["fulfilled", "fulfilled"]);
  });

  it("leaves no bank questions behind for a staged version a newer one replaced", async () => {
    const { lesson, skill, workflowRunId } = await claimedLesson();

    await saveReadyLesson({
      language: "en",
      lessonId: lesson.id,
      screens: [screen(skill.id)],
      summary: { ideas: [], shape: "hub" },
      workflowRunId,
    });

    const stage = () =>
      stageLessonVersion({
        language: "en",
        lessonId: lesson.id,
        replaces: 1,
        screens: [numericScreen(skill.id)],
        summary: { ideas: [], shape: "hub" },
      });

    await stage();
    const version = await stage();
    await publishStagedLessonVersion({ lessonId: lesson.id, version: version ?? 0 });

    const published = await prisma.orm.public.Step.where({
      lessonId: lesson.id,
      version: version ?? 0,
    }).firstOrThrow();

    await expect(
      prisma.orm.public.Item.where({ skillId: skill.id }).select("id").all(),
    ).resolves.toStrictEqual([{ id: published.itemId }]);
  });

  it("repairs skills in replacement versions too", async () => {
    const { lesson, skill, workflowRunId } = await claimedLesson();

    await saveReadyLesson({
      language: "en",
      lessonId: lesson.id,
      screens: [screen(skill.id)],
      summary: { ideas: [], shape: "hub" },
      workflowRunId,
    });

    await stageLessonVersion({
      language: "en",
      lessonId: lesson.id,
      replaces: 1,
      screens: [screen()],
      summary: { ideas: [], shape: "hub" },
    });

    await expect(
      prisma.orm.public.Step.where({ lessonId: lesson.id, version: 2 }).firstOrThrow(),
    ).resolves.toMatchObject({ skillId: skill.id });
  });
});
