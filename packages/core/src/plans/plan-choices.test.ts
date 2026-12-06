import { prisma } from "@zoonk/db";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { reportExamResult } from "../exams/results/report-exam-result";
import { getGoalPreparation } from "../preparation/get-goal-preparation";
import { answerOnboardingQuestion } from "../view-models/onboarding/answer-onboarding-question";
import { TOPICS, day, enemBiologyGoal, isoDay, setClock } from "./_test-utils/enem-biology";
import { changeGoalPlan } from "./change-goal-plan";
import { createGoalPlan } from "./create-goal-plan";
import { getPlanBasesAdvice } from "./get-bases-advice";
import { getGoalPlan } from "./get-goal-plan";
import { type PlanOperation } from "./plan-contract";
import { previewPlanChange } from "./preview-plan-change";
import { refreshGoalPlan } from "./refresh-goal-plan";

async function setup(options: Parameters<typeof enemBiologyGoal>[0]) {
  const built = await enemBiologyGoal(options);

  mockSession(built.user.id);
  await createGoalPlan({ goalId: built.goal.id, graph: built.graph });

  return built;
}

async function readPlan(goalId: string) {
  const result = await getGoalPlan(goalId);

  if (result.status !== "ready") {
    throw new Error(`Expected the plan, got ${result.status}`);
  }

  return result.plan;
}

async function readBasesAdvice(goalId: string) {
  const result = await getPlanBasesAdvice(goalId);

  if (result.status !== "ready") {
    throw new Error(`Expected the bases advice, got ${result.status}`);
  }

  return result.advice;
}

async function change(goalId: string, operations: PlanOperation[]) {
  return changeGoalPlan({ goalId, input: { operations: operations as never, timeZone: "UTC" } });
}

async function findQuickLesson(skillId: string) {
  return prisma.lesson.findFirst({
    select: { contentStatus: true, id: true },
    where: { identityKey: { endsWith: `quick:${skillId}` } },
  });
}

async function lessonItems({ planId, skillId }: { planId: string; skillId: string }) {
  return prisma.planItem.findMany({
    orderBy: { position: "asc" },
    where: { kind: "lesson", planId, skillId },
  });
}

describe("bases a learner chooses how to study", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    setClock(0);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("previews a quick lesson without writing anything, and saving the choice plans the base's quick lesson", async () => {
    const { goal, living, plan } = await setup({ dailyMinutes: 5, days: 90 });
    const quickChoice = [{ choice: "quick" as const, skillId: living.id }];

    const preview = await previewPlanChange({
      goalId: goal.id,
      input: { operations: [{ choices: quickChoice, kind: "setBaseChoices" }], timeZone: "UTC" },
    });

    expect(preview).toMatchObject({ preview: { ready: true, unchanged: false }, status: "ready" });
    await expect(findQuickLesson(living.id)).resolves.toBeNull();

    await change(goal.id, [{ choices: quickChoice, kind: "setBaseChoices" }]);

    const [quickLesson, livingItems] = await Promise.all([
      findQuickLesson(living.id),
      lessonItems({ planId: plan.id, skillId: living.id }),
    ]);

    expect(livingItems.map((item) => item.lessonId)).toStrictEqual([quickLesson?.id]);
  });

  it("offers a base whose core the learner studied only deep study, and refuses a quick lesson for it", async () => {
    const { goal, living, plan } = await setup({ days: 30, size: 3 });
    const learnFirst = [{ choice: "essential" as const, skillId: living.id }];
    const quickChoice = [{ choice: "quick" as const, skillId: living.id }];

    await change(goal.id, [{ choices: learnFirst, kind: "setBaseChoices" }]);

    const core = await lessonItems({ planId: plan.id, skillId: living.id });

    await prisma.planItem.updateMany({
      data: { completedAt: day(0), status: "done" },
      where: { id: { in: core.map((item) => item.id) } },
    });

    await refreshGoalPlan({ goalId: goal.id });

    const view = await readPlan(goal.id);

    expect(view.bases?.items.find((item) => item.skillId === living.id)).toMatchObject({
      choices: ["deep"],
      studied: true,
    });

    const before = await prisma.plan.findUniqueOrThrow({
      include: { items: { orderBy: { position: "asc" } } },
      where: { id: plan.id },
    });

    const operations: PlanOperation[] = [{ choices: quickChoice, kind: "setBaseChoices" }];

    await expect(
      previewPlanChange({
        goalId: goal.id,
        input: { operations: operations as never, timeZone: "UTC" },
      }),
    ).resolves.toStrictEqual({ error: "baseChoiceClosed", status: "invalid" });

    await expect(change(goal.id, operations)).resolves.toStrictEqual({
      error: "baseChoiceClosed",
      status: "invalid",
    });

    const after = await prisma.plan.findUniqueOrThrow({
      include: { items: { orderBy: { position: "asc" } } },
      where: { id: plan.id },
    });

    expect(core.length).toBeGreaterThan(0);
    expect(after).toStrictEqual(before);
  });

  it("saves what the preview said, each time the learner switches a base and back", async () => {
    const { goal, library, living, plan } = await setup({ days: 30 });
    const topicOf = new Map(library.skills.map((skill, index) => [skill.id, TOPICS[index] ?? ""]));

    const listTopics = async () => {
      const items = await prisma.planItem.findMany({ where: { planId: plan.id } });
      const planned = items.filter((item) => item.status !== "skipped" && item.skillId);
      const topics = new Set(planned.map((item) => topicOf.get(item.skillId ?? "") ?? ""));
      return [...topics].toSorted((a, b) => a.localeCompare(b));
    };

    const switchTo = async (choice: "deep" | "essential" | "quick") => {
      const operations: PlanOperation[] = [
        { choices: [{ choice, skillId: living.id }], kind: "setBaseChoices" },
      ];

      const before = await listTopics();

      const preview = await previewPlanChange({
        goalId: goal.id,
        input: { operations: operations as never, timeZone: "UTC" },
      });

      const saved = await change(goal.id, operations);
      const effect = preview.status === "ready" ? preview.preview.effect : null;
      const added = (effect?.topicsAdded ?? []).flatMap((area) => area.topics);
      const leftOut = new Set((effect?.topicsLeftOut ?? []).flatMap((area) => area.topics));
      const expected = [...before.filter((topic) => !leftOut.has(topic)), ...added];

      return {
        after: await listTopics(),
        effect,
        expected: expected.toSorted((a, b) => a.localeCompare(b)),
        saved,
      };
    };

    const deep = await switchTo("deep");

    expect(deep.saved).toMatchObject({ change: { effect: deep.effect, status: "applied" } });
    expect(deep.after).toStrictEqual(deep.expected);

    const quick = await switchTo("quick");

    expect(quick.saved).toMatchObject({ change: { effect: quick.effect, status: "applied" } });
    expect(quick.after).toStrictEqual(quick.expected);

    const core = await switchTo("essential");

    expect(core.saved).toMatchObject({ change: { effect: core.effect, status: "applied" } });
    expect(core.after).toStrictEqual(core.expected);

    const quickAgain = await switchTo("quick");

    expect(quickAgain.saved).toMatchObject({
      change: { effect: quickAgain.effect, status: "applied" },
    });

    expect(quickAgain.after).toStrictEqual(quickAgain.expected);
  });
});

describe("onboarding's last answer", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    setClock(0);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("settles the new plan: its bases follow the recommendation for the learner's time, and an exam can study everything", async () => {
    const { goal } = await setup({ days: 30 });

    await expect(
      answerOnboardingQuestion({
        goalId: goal.id,
        input: { dailyMinutes: 240, fullCourse: true, question: "schedule", timeZone: "UTC" },
      }),
    ).resolves.toStrictEqual({ movedTo: null, status: "saved" });

    const viewed = await readPlan(goal.id);

    expect(viewed.bases).toMatchObject({ items: [{ choice: "deep" }] });
    await expect(readBasesAdvice(goal.id)).resolves.toMatchObject({ recommended: "deep" });
    expect(viewed.schedule.fullCourse).toBe(true);
  });

  it("keeps the learner's own choice for the bases", async () => {
    const { goal, living } = await setup({ days: 30 });

    await change(goal.id, [
      { choices: [{ choice: "skip", skillId: living.id }], kind: "setBaseChoices" },
    ]);

    await answerOnboardingQuestion({
      goalId: goal.id,
      input: { dailyMinutes: 240, question: "schedule", timeZone: "UTC" },
    });

    const viewed = await readPlan(goal.id);

    expect(viewed.bases?.items[0]).toMatchObject({ choice: "skip", skillId: living.id });
  });
});

describe("studying everything", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    setClock(0);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("brings back work missed days set aside, as the same item", async () => {
    const { goal, plan } = await setup({ days: 30 });

    const aside = await prisma.planItem.findFirstOrThrow({
      orderBy: { position: "asc" },
      where: { kind: "lesson", lessonId: { not: null }, planId: plan.id, status: "todo" },
    });

    await prisma.planItem.update({ data: { status: "skipped" }, where: { id: aside.id } });

    await expect(
      change(goal.id, [{ fullCourse: true, kind: "setFullCourse" }]),
    ).resolves.toMatchObject({ status: "applied" });

    const items = await prisma.planItem.findMany({
      where: { lessonId: aside.lessonId, planId: plan.id },
    });

    expect(items).toMatchObject([{ id: aside.id, status: "todo" }]);
  });

  it("keeps the learner's pace once they study everything after the exam", async () => {
    const { goal } = await setup({ days: 30 });
    const before = await readPlan(goal.id);

    expect(before.status).toStrictEqual({ kind: "onTrack" });

    await change(goal.id, [{ fullCourse: true, kind: "setFullCourse" }]);

    const [viewed, preparation] = await Promise.all([
      readPlan(goal.id),
      getGoalPreparation(goal.id),
    ]);

    expect(viewed.status).toStrictEqual({ kind: "onTrack" });

    expect(preparation).toMatchObject({
      preparation: { status: { kind: "onTrack" } },
      status: "ready",
    });
  });
});

async function listMockDays({ from, planId }: { from: Date; planId: string }) {
  const mocks = await prisma.planItem.findMany({
    orderBy: { scheduledFor: "asc" },
    where: { kind: "mock", planId, scheduledFor: { gte: from }, status: "todo" },
  });

  return mocks.flatMap((item) => item.scheduledFor?.toISOString().slice(0, 10) ?? []);
}

describe("the plan's mock days", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    setClock(0);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps the next mock's day when the learner moves the exam's date", async () => {
    const { goal, plan } = await setup({ days: 200 });

    setClock(4);
    const before = await listMockDays({ from: day(4), planId: plan.id });

    expect(before.length).toBeGreaterThan(1);

    await change(goal.id, [{ kind: "setTargetDate", targetDate: isoDay(193) }]);

    const after = await listMockDays({ from: day(4), planId: plan.id });

    expect(after.slice(0, 2)).toStrictEqual(before.slice(0, 2));
  });

  it("says when a new daily time moves the next mock", async () => {
    const { goal, plan } = await setup({ days: 200 });

    setClock(10);
    const [before] = await listMockDays({ from: day(10), planId: plan.id });

    const result = await change(goal.id, [{ kind: "setDailyMinutes", minutes: 240 }]);
    const [after] = await listMockDays({ from: day(10), planId: plan.id });

    expect(after).not.toBe(before);
    expect(result).toMatchObject({ change: { effect: { nextMock: { after, before } } } });
  });
});

describe("after an exam that the learner studies everything for", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    setClock(0);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("proposes the next sitting's date once the learner says how it went", async () => {
    const examDay = isoDay(30);
    const citation = { passage: "", sourceId: "notice" };

    const { goal, plan } = await setup({
      days: 30,
      edition: {
        check: null,
        citations: [],
        dates: [{ citation, date: examDay, kind: "exam", label: "Prova", startTime: null }],
        noticeUrl: null,
        questionCount: null,
        sourceHash: null,
        timeZone: null,
        year: 2026,
      },
    });

    await change(goal.id, [{ fullCourse: true, kind: "setFullCourse" }]);

    setClock(31);

    await expect(
      reportExamResult({
        goalId: goal.id,
        input: { maxScore: null, passed: null, scale: "irt", score: 640 },
      }),
    ).resolves.toMatchObject({ status: "reported" });

    const proposal = await prisma.planChange.findFirstOrThrow({
      where: { planId: plan.id, status: "proposed" },
    });

    const operations = (proposal.payload as { operations: { kind: string; targetDate?: string }[] })
      .operations;

    const [nextSitting] = operations;

    expect(nextSitting).toMatchObject({ estimated: true, kind: "setNoticeDate" });
    expect(nextSitting?.targetDate?.slice(0, 4)).toBe("2027");
  });
});
