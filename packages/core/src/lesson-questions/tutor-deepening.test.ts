import { randomUUID } from "node:crypto";
import { interpretPlanEdit } from "@zoonk/ai/tasks/plans/plan-edit-intent";
import { nameTopicSkills } from "@zoonk/ai/tasks/plans/topic-skill-names";
import { prisma } from "@zoonk/db";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { normalizeString } from "@zoonk/utils/string";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { loadLessonSpecInputs } from "../library/curriculum/lesson-spec-inputs";
import { planLibraryFixture, unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { parsePlanChangePayload } from "../plans/_utils/plan-change-payload";
import { changeGoalPlan } from "../plans/change-goal-plan";
import { createGoalPlan } from "../plans/create-goal-plan";
import { decidePlanChange } from "../plans/decide-plan-change";
import { getGoalPlan } from "../plans/get-goal-plan";
import { parsePlanSettings } from "../plans/planner/plan-state";
import { prepareDeepeningLesson } from "../plans/prepare-deepening-lesson";
import { proposeTutorPlanChange } from "./propose-tutor-plan-change";

const NOW = new Date("2026-11-28T12:00:00Z");
const DEVELOPMENT = "Desenvolvimento de sistemas";
const LAW = "Direito público";
const OTHER = "Administração pública";
const TITLE = "Pilhas e filas";
const ASK = "Adiciona mais aulas sobre esse tema no meu plano.";
const REFINE = "Tira de outras áreas que não são desenvolvimento de sistemas.";

function mockPlanWords(
  operations: Awaited<ReturnType<typeof interpretPlanEdit>>["data"]["operations"],
) {
  vi.mocked(interpretPlanEdit).mockResolvedValueOnce({
    data: { leftOut: [], operations, summary: TITLE, understood: true },
    provenance: {
      generatedAt: NOW.toISOString(),
      latencyMs: 1,
      model: "google/gemini-3.5-flash-lite",
      promptVersion: "test",
      provider: "google",
      requestedModel: "google/gemini-3.5-flash-lite",
      runId: "deepening-fixture",
      usage: {},
    },
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  });
}

function mockDeepening(payFrom?: string[]) {
  mockPlanWords([{ kind: "deepenTopic", objective: null, payFrom, revise: payFrom !== undefined }]);
}

async function asking({
  goalId,
  request,
  threadId,
}: {
  goalId: string;
  request: string;
  threadId: string;
}) {
  const question = await prisma.lessonQuestion.create({
    data: {
      contextKind: "lesson",
      contextSnapshot: {},
      generationRevision: 1,
      goalId,
      question: request,
      requestFingerprint: randomUUID(),
      requestId: randomUUID(),
      status: "running",
      threadId,
    },
  });

  return { questionId: question.id, request, revision: 1 };
}

async function extraLesson({
  skillId,
  title,
  userId,
}: {
  skillId: string;
  title: string;
  userId: string;
}) {
  const lesson = await libraryLessonFixture({
    contentStatus: "completed",
    language: "en",
    ownerId: userId,
    title,
    visibility: "private",
  });

  await Promise.all([
    lessonSkillFixture({ lessonId: lesson.id, skillId }),
    libraryStepFixture({ lessonId: lesson.id }),
  ]);

  return lesson;
}

async function setup(dailyMinutes: number, { finished = true } = {}) {
  const user = await userFixture();

  const library = await planLibraryFixture({
    chapterPerSkill: true,
    skills: [
      { area: DEVELOPMENT, lessons: 5, weight: 5 },
      { area: DEVELOPMENT, lessons: 5, weight: 5 },
      { area: LAW, lessons: 12, weight: 2 },
      { area: OTHER, lessons: 10, weight: 2 },
    ],
  });

  const [anchor] = library.lessons;
  const [skill] = library.graph.skills;

  if (!anchor || !skill) {
    throw new Error("The fixture needs a development lesson");
  }

  const { goal, plan } = await unplannedGoalFixture({
    dailyMinutes,
    kind: "exam",
    settings: { focusAreas: [DEVELOPMENT], startDate: "2026-11-28" },
    targetDate: new Date("2026-12-11"),
    timezone: "UTC",
    userId: user.id,
  });

  await Promise.all([
    prisma.lesson.update({
      data: {
        contentStatus: "completed",
        normalizedTitle: normalizeString(TITLE),
        ownerId: user.id,
        title: TITLE,
        visibility: "private",
      },
      where: { id: anchor.id },
    }),
    libraryStepFixture({
      content: { text: "Worked examples", title: "Operações com pilhas" },
      lessonId: anchor.id,
      skillId: skill.skillId,
    }),
  ]);

  await createGoalPlan({ goalId: goal.id, graph: library.graph });

  if (finished) {
    await prisma.planItem.updateMany({
      data: { completedAt: NOW, status: "done" },
      where: { lessonId: anchor.id, planId: plan.id },
    });
  }

  const thread = await prisma.lessonQuestionThread.create({
    data: { kind: "lesson", libraryLessonId: anchor.id, userId: user.id },
  });

  mockSession(user.id);

  return { anchor, goal, library, plan, skill, thread, user };
}

describe("deepening the topic in a lesson thread", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("replaces only the same thread's card and keeps its exam area's lessons", async () => {
    const { goal, library, plan, skill, thread, user } = await setup(22);

    const [relatedSkill, unrelatedSkill] = await Promise.all([
      skillFixture({ name: `${skill.name} avançado` }),
      skillFixture({ name: `${skill.name.split(" ")[0]} direito financeiro` }),
    ]);

    const [wrong, right, unrelated] = await Promise.all([
      extraLesson({ skillId: skill.skillId, title: "Árvores binárias", userId: user.id }),
      extraLesson({
        skillId: relatedSkill.id,
        title: "Aplicações de pilhas e filas",
        userId: user.id,
      }),
      extraLesson({
        skillId: unrelatedSkill.id,
        title: "Pilhas e filas de precatórios",
        userId: user.id,
      }),
    ]);

    const readTarget = () =>
      prisma.planItem.findMany({
        orderBy: { lessonId: "asc" },
        select: { lessonId: true },
        where: {
          lessonId: { not: null },
          planId: plan.id,
          scheduledFor: { lte: goal.targetDate ?? NOW },
          skillId: { in: library.graph.skills.slice(0, 2).map((entry) => entry.skillId) },
          status: { not: "skipped" },
        },
      });

    const before = await readTarget();
    mockDeepening();

    const first = await proposeTutorPlanChange(
      await asking({ goalId: goal.id, request: ASK, threadId: thread.id }),
    );

    expect(first.status).toBe("proposed");

    if (first.status !== "proposed") {
      return;
    }

    expect(interpretPlanEdit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        lesson: expect.objectContaining({ area: DEVELOPMENT, finished: true, title: TITLE }),
        request: ASK,
      }),
    );

    expect(first.change.deepen).toMatchObject({
      incoming: expect.arrayContaining([
        expect.objectContaining({ kind: "redo", title: TITLE }),
        expect.objectContaining({ kind: "ready", title: right.title }),
      ]),
      keptArea: DEVELOPMENT,
    });

    expect(first.change.operations[0]).toMatchObject({
      kind: "deepenTopic",
      lessonIds: [right.id],
    });

    expect(first.change.operations[0]).not.toMatchObject({ lessonIds: [wrong.id] });
    expect(first.change.operations[0]).not.toMatchObject({ lessonIds: [unrelated.id] });
    await expect(readTarget()).resolves.toStrictEqual(before);

    const otherThread = await prisma.lessonQuestionThread.create({
      data: { goalId: goal.id, kind: "plan", userId: user.id },
    });

    mockPlanWords([
      {
        kind: "addTopics",
        startDate: null,
        topics: [{ area: DEVELOPMENT, description: TITLE, name: TITLE }],
      },
    ]);

    const otherCard = await proposeTutorPlanChange(
      await asking({
        goalId: goal.id,
        request: `Quero mais aulas sobre ${TITLE}`,
        threadId: otherThread.id,
      }),
    );

    expect(otherCard.status).toBe("proposed");

    if (otherCard.status !== "proposed") {
      return;
    }

    expect(otherCard.change.operations[0]).toMatchObject({
      kind: "deepenTopic",
      skillId: skill.skillId,
    });

    await decidePlanChange({
      changeId: first.change.id,
      goalId: goal.id,
      input: { status: "declined", timeZone: "UTC" },
    });

    mockDeepening([]);

    const revised = await proposeTutorPlanChange(
      await asking({ goalId: goal.id, request: REFINE, threadId: thread.id }),
    );

    expect(revised.status).toBe("proposed");

    if (revised.status !== "proposed") {
      return;
    }

    expect(interpretPlanEdit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        openProposal: expect.objectContaining({ objective: TITLE, status: "declined" }),
        request: REFINE,
      }),
    );

    expect(revised.replaced).toStrictEqual([first.change.id]);

    expect(revised.change.operations[0]).toMatchObject({ kind: "deepenTopic" });
    expect(revised.change.operations[0]).not.toHaveProperty("payFrom");

    expect(nameTopicSkills).not.toHaveBeenCalled();
    expect(revised.change.deepen?.donors.length).toBeGreaterThan(0);

    expect(
      revised.change.deepen?.donors.every(
        (donor) => donor.area !== DEVELOPMENT && donor.evidence.kind === "priority",
      ),
    ).toBe(true);

    const statusOfOtherCard = () =>
      prisma.planChange.findUnique({
        select: { status: true },
        where: { id: otherCard.change.id },
      });

    await expect(statusOfOtherCard()).resolves.toMatchObject({ status: "proposed" });

    const accepted = await decidePlanChange({
      changeId: revised.change.id,
      goalId: goal.id,
      input: { quote: revised.change.quote, status: "applied", timeZone: "UTC" },
    });

    if (accepted.status !== "updated") {
      throw new Error(`Expected to accept the deepening, got ${accepted.status}`);
    }

    const redoDay = accepted.change?.deepen?.incoming.find(({ kind }) => kind === "redo")?.day;

    expect(redoDay).toStrictEqual(expect.any(String));
    expect(accepted.change?.status).toBe("applied");

    await expect(readTarget()).resolves.toStrictEqual(expect.arrayContaining(before));
    await expect(statusOfOtherCard()).resolves.toMatchObject({ status: "replaced" });

    const stored = await prisma.plan.findUniqueOrThrow({
      select: { settings: true },
      where: { id: plan.id },
    });

    expect(parsePlanSettings(stored.settings).lessonRedos).toMatchObject([
      {
        id: revised.change.id,
        lessonId: expect.any(String),
        scheduledFor: redoDay,
        status: "pending",
      },
    ]);

    await expect(getGoalPlan(goal.id)).resolves.toMatchObject({
      plan: { pendingRedos: [expect.objectContaining({ date: redoDay, id: revised.change.id })] },
      status: "ready",
    });

    await expect(
      decidePlanChange({
        changeId: revised.change.id,
        goalId: goal.id,
        input: { status: "undone", timeZone: "UTC" },
      }),
    ).resolves.toMatchObject({ status: "updated" });

    const restored = await prisma.plan.findUniqueOrThrow({
      select: { settings: true },
      where: { id: plan.id },
    });

    expect(parsePlanSettings(restored.settings).lessonRedos ?? []).toStrictEqual([]);
  });

  it("brings donor lessons back when the learner adds study time", async () => {
    const { goal, plan, skill, thread, user } = await setup(22);
    await extraLesson({ skillId: skill.skillId, title: `Aplicações de ${TITLE}`, userId: user.id });
    mockPlanWords([{ kind: "deepenTopic", objective: null, payFrom: [LAW, OTHER], revise: false }]);

    const proposal = await proposeTutorPlanChange(
      await asking({
        goalId: goal.id,
        request: `${ASK} Tira de ${LAW} e ${OTHER}.`,
        threadId: thread.id,
      }),
    );

    if (proposal.status !== "proposed") {
      throw new Error(`Expected a funded deepening, got ${proposal.status}`);
    }

    const [operation] = proposal.change.operations;

    if (operation?.kind !== "deepenTopic" || !operation.donorLessonIds?.length) {
      throw new Error("The fixture must trade at least one lesson");
    }

    const donorsOnPlan = () =>
      prisma.planItem.count({
        where: { lessonId: { in: operation.donorLessonIds }, planId: plan.id, status: "todo" },
      });

    await expect(
      decidePlanChange({
        changeId: proposal.change.id,
        goalId: goal.id,
        input: { quote: proposal.change.quote, status: "applied", timeZone: "UTC" },
      }),
    ).resolves.toMatchObject({ change: { status: "applied" } });

    await expect(donorsOnPlan()).resolves.toBe(0);

    await expect(
      changeGoalPlan({
        goalId: goal.id,
        input: { operations: [{ kind: "setDailyMinutes", minutes: 240 }], timeZone: "UTC" },
      }),
    ).resolves.toMatchObject({ status: "applied" });

    await expect(donorsOnPlan()).resolves.toBe(operation.donorLessonIds.length);
  });

  it("reports the other requests when a matching topic takes the proposal", async () => {
    const { goal, user } = await setup(40);

    const thread = await prisma.lessonQuestionThread.create({
      data: { goalId: goal.id, kind: "plan", userId: user.id },
    });

    mockPlanWords([
      { kind: "setDailyMinutes", minutes: 60 },
      {
        kind: "addTopics",
        startDate: null,
        topics: [
          { area: DEVELOPMENT, description: TITLE, name: TITLE },
          { area: DEVELOPMENT, description: "Directed graphs", name: "Grafos dirigidos" },
        ],
      },
    ]);

    await expect(
      proposeTutorPlanChange(
        await asking({
          goalId: goal.id,
          request: `60 minutos por dia e mais aulas sobre ${TITLE} e grafos dirigidos`,
          threadId: thread.id,
        }),
      ),
    ).resolves.toMatchObject({
      leftOut: ["60 minutes a day", "add lessons on Grafos dirigidos"],
      status: "proposed",
    });

    expect(nameTopicSkills).not.toHaveBeenCalled();
  });

  it("explains when an unwritten topic is already scheduled", async () => {
    const { anchor, goal, plan, user } = await setup(40, { finished: false });

    const item = await prisma.planItem.findFirstOrThrow({
      where: { lessonId: anchor.id, planId: plan.id, status: "todo" },
    });

    await prisma.lesson.update({ data: { contentStatus: "pending" }, where: { id: anchor.id } });

    const thread = await prisma.lessonQuestionThread.create({
      data: { goalId: goal.id, kind: "plan", userId: user.id },
    });

    mockPlanWords([
      {
        kind: "addTopics",
        startDate: null,
        topics: [{ area: DEVELOPMENT, description: TITLE, name: TITLE }],
      },
    ]);

    await expect(
      proposeTutorPlanChange(
        await asking({
          goalId: goal.id,
          request: `Quero mais aulas sobre ${TITLE}`,
          threadId: thread.id,
        }),
      ),
    ).resolves.toMatchObject({
      plannedTopic: { date: item.scheduledFor?.toISOString().slice(0, 10), title: TITLE },
      reason: "alreadyIn",
      status: "unchanged",
    });
  });

  it("clears a waiting card when a plan rebuild finds its anchor unavailable", async () => {
    const { anchor, goal, thread } = await setup(40);
    mockDeepening();

    const proposal = await proposeTutorPlanChange(
      await asking({ goalId: goal.id, request: ASK, threadId: thread.id }),
    );

    expect(proposal).toMatchObject({ change: { deepen: { topic: TITLE } }, status: "proposed" });

    if (proposal.status !== "proposed") {
      return;
    }

    await prisma.lesson.update({ data: { contentStatus: "pending" }, where: { id: anchor.id } });

    await expect(
      changeGoalPlan({
        goalId: goal.id,
        input: { operations: [{ kind: "setDailyMinutes", minutes: 45 }], timeZone: "UTC" },
      }),
    ).resolves.toMatchObject({ status: "applied" });

    const waiting = await prisma.planChange.findUniqueOrThrow({
      where: { id: proposal.change.id },
    });

    const payload = parsePlanChangePayload(waiting.payload);

    expect(waiting.status).toBe("proposed");
    expect(payload.effect).toBeNull();
    expect(payload.deepen).toBeUndefined();
  });

  it("queues one lesson on a Library miss only after confirmation", async () => {
    const { goal, thread, user } = await setup(40);
    mockDeepening();

    const proposal = await proposeTutorPlanChange(
      await asking({ goalId: goal.id, request: ASK, threadId: thread.id }),
    );

    expect(proposal.status).toBe("proposed");

    if (proposal.status !== "proposed") {
      return;
    }

    expect(proposal.change.deepen?.incoming.map(({ kind }) => kind)).toStrictEqual(["redo", "new"]);

    const input = { changeId: proposal.change.id, goalId: goal.id, userId: user.id };

    await expect(prepareDeepeningLesson(input)).resolves.toBeNull();

    await expect(
      decidePlanChange({
        changeId: proposal.change.id,
        goalId: goal.id,
        input: { quote: proposal.change.quote, status: "applied", timeZone: "UTC" },
      }),
    ).resolves.toMatchObject({ change: { status: "applied" } });

    const lessonId = await prepareDeepeningLesson(input);

    if (!lessonId) {
      throw new Error("The approved written lesson must have an ID");
    }

    await expect(loadLessonSpecInputs(lessonId)).resolves.toMatchObject({
      prompt: { deepening: { anchor: { title: TITLE }, objective: TITLE } },
    });

    await expect(prepareDeepeningLesson(input)).resolves.toBe(lessonId);

    await expect(
      prisma.lesson.findFirst({ where: { id: lessonId ?? "", ownerId: user.id } }),
    ).resolves.toMatchObject({
      contentStatus: "pending",
      description: TITLE,
      visibility: "private",
    });
  });

  it("keeps the anchor's pending plan lesson without offering a redo of an earlier play", async () => {
    const { anchor, goal, plan, thread, user } = await setup(40, { finished: false });

    await learningEventFixture({
      contentIds: { lessonId: anchor.id },
      endedAt: NOW,
      userId: user.id,
    });

    const anchorItem = () =>
      prisma.planItem.findFirstOrThrow({ where: { lessonId: anchor.id, planId: plan.id } });

    await expect(anchorItem()).resolves.toMatchObject({ status: "todo" });

    mockDeepening();

    const proposal = await proposeTutorPlanChange(
      await asking({ goalId: goal.id, request: ASK, threadId: thread.id }),
    );

    expect(proposal).toMatchObject({
      change: { deepen: { incoming: [expect.objectContaining({ kind: "new" })] } },
      status: "proposed",
    });

    if (proposal.status !== "proposed") {
      return;
    }

    await expect(
      decidePlanChange({
        changeId: proposal.change.id,
        goalId: goal.id,
        input: { quote: proposal.change.quote, status: "applied", timeZone: "UTC" },
      }),
    ).resolves.toMatchObject({ change: { status: "applied" } });

    await expect(anchorItem()).resolves.toMatchObject({ status: "todo" });

    const stored = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });

    expect(parsePlanSettings(stored.settings).lessonRedos ?? []).toStrictEqual([]);
  });
});
