import { prisma } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { createPathGoals } from "./create-goals";
import { getPathGoal } from "./get-goal";
import { type GoalDraft, goalCreateInputSchema } from "./goal-contract";
import { listCurrentUserGoalPaths } from "./list-current-user-goals";

/** Before other tests' learning events, so their pace never changes these plans. */
const NOW = new Date("2020-09-28T12:00:00Z");

function draft(attrs: Partial<GoalDraft> = {}): GoalDraft {
  return {
    kind: "learn",
    language: "en",
    prompt: "I want to understand AI",
    title: "Understand AI",
    ...attrs,
  };
}

async function useLearner({ plus = false } = {}) {
  const user = await userFixture();

  if (plus) {
    await prisma.subscription.create({
      data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
    });
  }

  mockSession(user.id);
  return user;
}

describe(createPathGoals, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("requires a signed-in learner", async () => {
    mockSession(null);

    await expect(createPathGoals({ goals: [draft()] })).resolves.toStrictEqual({
      status: "unauthorized",
    });
  });

  it("creates the goal with an empty plan, and makes it the main goal", async () => {
    const user = await useLearner();

    const result = await createPathGoals({
      goals: [draft({ details: { level: "basic" } })],

      timeZone: "America/Sao_Paulo",
    });

    expect(result).toMatchObject({
      goals: [
        {
          details: { level: "basic" },
          isActive: true,
          plan: { lessonsTotal: 0, phaseCount: 0, ready: false },
        },
      ],
      refused: [],
      status: "created",
    });

    const goalId = result.status === "created" ? result.goals[0]?.id : "";
    const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId } });

    expect(plan.settings).not.toHaveProperty("weekdayMinutes");

    const profile = await prisma.userLearningProfile.findUniqueOrThrow({
      where: { userId: user.id },
    });

    expect(profile.activeGoalId).toBe(goalId);
  });

  it("starts a language goal's plan stopping at its aim", async () => {
    await useLearner();

    const result = await createPathGoals({
      goals: [
        draft({
          details: { targetScore: "A2" },
          kind: "language",
          prompt: "Italian for my trip",
          targetLanguage: "it",
          title: "Learn Italian",
        }),
      ],
      timeZone: "America/Sao_Paulo",
    });

    const goalId = result.status === "created" ? result.goals[0]?.id : "";
    const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId } });

    expect(plan.settings).toMatchObject({ stopsAtAim: true });
  });

  it("starts Serbian named in Latin as the one Serbian course, read in Latin", async () => {
    const user = await useLearner();

    const latin = goalCreateInputSchema.parse({
      goals: [
        draft({
          kind: "language",
          prompt: "Želim da učim srpski",
          targetLanguage: "sr-Latn",
          title: "Serbian",
        }),
      ],
    });

    await expect(createPathGoals(latin)).resolves.toMatchObject({
      goals: [{ readingScript: "Latn", targetLanguage: "sr", targetRegion: null }],
      status: "created",
    });

    await expect(
      prisma.learnerLanguage.findMany({
        select: { language: true, readingScript: true },
        where: { userId: user.id },
      }),
    ).resolves.toStrictEqual([{ language: "sr", readingScript: "Latn" }]);
  });

  it("saves a country's Serbian goal's script for Serbian, so its goal reads in it", async () => {
    const user = await useLearner();

    const input = goalCreateInputSchema.parse({
      goals: [
        draft({
          kind: "language",
          prompt: "Serbian as they speak it in Podgorica",
          readingScript: "Latn",
          targetLanguage: "sr-ME",
          title: "Serbian",
        }),
      ],
    });

    await expect(createPathGoals(input)).resolves.toMatchObject({
      goals: [{ readingScript: "Latn" }],
      status: "created",
    });

    await expect(
      prisma.learnerLanguage.findMany({
        select: { language: true, readingScript: true },
        where: { userId: user.id },
      }),
    ).resolves.toStrictEqual([{ language: "sr", readingScript: "Latn" }]);
  });

  it("keeps the learner's script when a Serbian goal names none", async () => {
    const user = await useLearner({ plus: true });

    await prisma.learnerLanguage.create({
      data: { language: "sr", readingScript: "Latn", userId: user.id },
    });

    const input = goalCreateInputSchema.parse({
      goals: [
        draft({ kind: "language", prompt: "Serbian", targetLanguage: "sr", title: "Serbian" }),
      ],
    });

    await expect(createPathGoals(input)).resolves.toMatchObject({
      goals: [{ readingScript: "Latn", targetLanguage: "sr" }],
    });

    expect(
      goalCreateInputSchema.safeParse({
        goals: [draft({ kind: "language", readingScript: "Latn", targetLanguage: "ru" })],
      }).success,
    ).toBe(false);
  });

  it("gives a language certificate's exam goal the language it tests when onboarding leaves it out", async () => {
    await useLearner();

    const result = await createPathGoals({
      goals: [
        draft({
          details: { examName: "DELE B2" },
          kind: "exam",
          prompt: "quero passar no DELE B2",
          title: "Passar no DELE B2",
        }),
      ],
    });

    const goalId = result.status === "created" ? result.goals[0]?.id : "";
    const goal = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });

    expect(goal.targetLanguage).toBe("es");
  });

  it("gives an exam goal the language its notice says the exam tests, whatever the exam is called", async () => {
    await useLearner({ plus: true });

    const testedLanguage = {
      citation: {
        passage: "PTE Academic is a computer-based academic English test.",
        sourceId: "s",
      },
      language: "en",
    };

    const [pte, ielts] = await Promise.all([
      examBlueprintFixture({
        name: "PTE Academic",
        structure: { formats: [], mock: null, rules: [], subjects: [], testedLanguage },
      }),
      examBlueprintFixture({ name: "IELTS Academic" }),
    ]);

    const result = await createPathGoals({
      goals: [
        draft({
          examBlueprintId: pte.id,
          kind: "exam",
          prompt: "I need 65 in PTE Academic",
          title: "PTE Academic 65",
        }),
        draft({
          examBlueprintId: ielts.id,
          kind: "exam",
          prompt: "IELTS band 7",
          title: "IELTS Academic band 7",
        }),
      ],
    });

    const ids = result.status === "created" ? result.goals.map((goal) => goal.id) : [];
    const goals = await prisma.goal.findMany({ where: { id: { in: ids } } });

    expect(
      Object.fromEntries(goals.map((goal) => [goal.title, goal.targetLanguage])),
    ).toStrictEqual({ "IELTS Academic band 7": "en", "PTE Academic 65": "en" });
  });

  it("creates three goals on Free", async () => {
    await useLearner();

    const result = await createPathGoals({
      goals: [draft(), draft({ title: "Chemistry" }), draft({ title: "Statistics" })],
    });

    expect(result).toMatchObject({
      goals: [{ title: "Understand AI" }, { title: "Chemistry" }, { title: "Statistics" }],
      refused: [],
      status: "created",
    });

    const [first] = result.status === "created" ? result.goals : [];
    await prisma.goal.update({ data: { status: "paused" }, where: { id: first?.id } });

    await expect(createPathGoals({ goals: [draft()] })).resolves.toMatchObject({
      refused: [
        { decision: { limit: { period: "day", resource: "goal" }, status: "limitReached" } },
      ],
      status: "refused",
    });
  });

  it("refuses an exam or course that doesn't exist or is another learner's", async () => {
    const [other] = await Promise.all([userFixture(), useLearner()]);

    const privateExam = await examBlueprintFixture({
      identityKey: `private:${other.id}:bioquimica-${crypto.randomUUID()}`,
      ownerId: other.id,
      visibility: "private",
    });

    await expect(
      createPathGoals({ goals: [draft({ examBlueprintId: crypto.randomUUID(), kind: "exam" })] }),
    ).resolves.toStrictEqual({ status: "invalidReference" });

    await expect(
      createPathGoals({ goals: [draft({ examBlueprintId: privateExam.id, kind: "exam" })] }),
    ).resolves.toStrictEqual({ status: "invalidReference" });
  });
});

describe(listCurrentUserGoalPaths, () => {
  it("lists the learner's goals and hides archived ones", async () => {
    const user = await useLearner({ plus: true });

    const created = await createPathGoals({
      goals: [draft({ title: "ENEM" }), draft({}), draft({ title: "Old" })],
    });

    const old = created.status === "created" ? created.goals.at(-1) : undefined;
    await prisma.goal.update({ data: { status: "archived" }, where: { id: old?.id } });

    const list = await listCurrentUserGoalPaths();

    expect(list).toMatchObject({ goals: [{ title: "ENEM" }, { title: "Understand AI" }] });

    expect(list?.goals).toHaveLength(2);

    mockSession(null);

    await expect(listCurrentUserGoalPaths()).resolves.toBeNull();

    const stranger = await userFixture();
    mockSession(stranger.id);

    await expect(getPathGoal(old?.id ?? "")).resolves.toStrictEqual({ status: "notFound" });

    mockSession(user.id);

    await expect(getPathGoal(old?.id ?? "")).resolves.toMatchObject({
      goal: { status: "archived" },
      status: "ready",
    });
  });

  it("reads the current phase from the first unfinished lesson in path order", async () => {
    const user = await useLearner();
    const goal = await goalFixture({ userId: user.id });

    const plan = await planFixture({
      goalId: goal.id,
      inputsKey: "path:fixture",
      phases: ["Basics", "Projects"].map((name) => ({ kind: "learn", name })),
    });

    await Promise.all(
      [
        { phase: 0, status: "done" as const },
        { phase: 1 },
        { phase: 0 },
        { kind: "boss" as const, phase: 0 },
        { phase: 1 },
      ].map((item, position) =>
        planItemFixture({ ...item, planId: plan.id, position, skillId: null }),
      ),
    );

    await expect(getPathGoal(goal.id)).resolves.toMatchObject({
      goal: { plan: { currentPhase: 1 } },
    });
  });

  it("counts known lessons toward progress and keeps set-aside lessons to study", async () => {
    const user = await useLearner();
    const [goal, skill] = await Promise.all([goalFixture({ userId: user.id }), skillFixture()]);

    const plan = await planFixture({
      goalId: goal.id,
      inputsKey: "path:fixture",
      phases: [{ kind: "learn", name: "Basics" }],
    });

    await Promise.all(
      [
        { status: "done" as const },
        { status: "skipped" as const },
        { status: "testedOut" as const },
        { status: "todo" as const },
        { lessons: 3, skillId: skill.id, status: "skipped" as const },
      ].map((item, position) =>
        planItemFixture({ skillId: null, ...item, planId: plan.id, position }),
      ),
    );

    await expect(getPathGoal(goal.id)).resolves.toMatchObject({
      goal: { plan: { lessonsDone: 2, lessonsTotal: 7 } },
    });
  });

  it("leads with the first active goal while none is picked, the goal the tabs show", async () => {
    const user = await useLearner({ plus: true });

    const created = await createPathGoals({
      goals: [draft({ title: "ENEM" }), draft({ title: "Chemistry" })],
    });

    const [first] = created.status === "created" ? created.goals : [];

    await Promise.all([
      prisma.goal.update({ data: { status: "paused" }, where: { id: first?.id } }),
      prisma.userLearningProfile.update({
        data: { activeGoalId: null },
        where: { userId: user.id },
      }),
    ]);

    const list = await listCurrentUserGoalPaths();

    expect(list?.goals.map((goal) => [goal.title, goal.isActive])).toStrictEqual([
      ["Chemistry", true],
      ["ENEM", false],
    ]);

    expect(list?.activeGoalId).toBe(list?.goals[0]?.id);
  });
});
