import { db, foundRow, matching, tables } from "@zoonk/db";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { reportExamResult } from "../exams/results/report-exam-result";
import { TOPICS, enemBiologyGoal, isoDay, setClock } from "./_test-utils/enem-biology";
import { changeGoalPath } from "./change-goal-plan";
import { createGoalPath } from "./create-goal-plan";
import { getGoalPath } from "./get-goal-plan";
import { previewPathChange } from "./path/edit-path";
import { type PlanOperation } from "./plan-contract";
import { refreshGoalPath } from "./refresh-goal-path";

async function setup(options: Parameters<typeof enemBiologyGoal>[0]) {
  const built = await enemBiologyGoal(options);

  mockSession(built.user.id);
  await createGoalPath({ goalId: built.goal.id, graph: built.graph });

  return built;
}

async function readPlan(goalId: string) {
  const result = await getGoalPath(goalId);

  if (result.status !== "ready") {
    throw new Error(`Expected the plan, got ${result.status}`);
  }

  return result.plan;
}

async function change(goalId: string, operations: PlanOperation[]) {
  return changeGoalPath({ goalId, input: { operations: operations as never, timeZone: "UTC" } });
}

async function findQuickLesson(skillId: string) {
  const lesson = await db.query.lessons.findFirst({
    columns: { contentStatus: true, id: true },
    where: { identityKey: { like: `%quick:${skillId}` } },
  });

  return lesson ?? null;
}

async function lessonItems({ planId, skillId }: { planId: string; skillId: string }) {
  return db.query.planItems.findMany({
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
    const { goal, living, plan } = await setup({ days: 90 });
    const quickChoice = [{ choice: "quick" as const, skillId: living.id }];

    const preview = await previewPathChange({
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

    await db
      .update(tables.planItems)
      .set({ completedAt: null, status: "done" })
      .where(matching.planItems({ id: { in: core.map((item) => item.id) } }));

    await refreshGoalPath({ goalId: goal.id });

    const view = await readPlan(goal.id);

    expect(view.bases?.items.find((item) => item.skillId === living.id)).toMatchObject({
      choices: ["deep"],
      studied: true,
    });

    const before = foundRow(
      await db.query.plans.findFirst({
        where: { id: plan.id },
        with: { items: { orderBy: { position: "asc" } } },
      }),
    );

    const operations: PlanOperation[] = [{ choices: quickChoice, kind: "setBaseChoices" }];

    await expect(
      previewPathChange({
        goalId: goal.id,
        input: { operations: operations as never, timeZone: "UTC" },
      }),
    ).resolves.toStrictEqual({ error: "baseChoiceClosed", status: "invalid" });

    await expect(change(goal.id, operations)).resolves.toStrictEqual({
      error: "baseChoiceClosed",
      status: "invalid",
    });

    const after = foundRow(
      await db.query.plans.findFirst({
        where: { id: plan.id },
        with: { items: { orderBy: { position: "asc" } } },
      }),
    );

    expect(core.length).toBeGreaterThan(0);
    expect(after).toStrictEqual(before);
  });

  it("saves what the preview said, each time the learner switches a base and back", async () => {
    const { goal, library, living, plan } = await setup({ days: 30 });
    const topicOf = new Map(library.skills.map((skill, index) => [skill.id, TOPICS[index] ?? ""]));

    const listTopics = async () => {
      const items = await db.query.planItems.findMany({ where: { planId: plan.id } });
      const planned = items.filter((item) => item.status !== "skipped" && item.skillId);
      const topics = new Set(planned.map((item) => topicOf.get(item.skillId ?? "") ?? ""));
      return [...topics].toSorted((a, b) => a.localeCompare(b));
    };

    const switchTo = async (choice: "deep" | "essential" | "quick") => {
      const operations: PlanOperation[] = [
        { choices: [{ choice, skillId: living.id }], kind: "setBaseChoices" },
      ];

      const preview = await previewPathChange({
        goalId: goal.id,
        input: { operations: operations as never, timeZone: "UTC" },
      });

      const saved = await change(goal.id, operations);
      const effect = preview.status === "ready" ? preview.preview.effect : null;

      return { after: await listTopics(), effect, saved };
    };

    const deep = await switchTo("deep");

    expect(deep.saved).toMatchObject({ change: { effect: deep.effect, status: "applied" } });
    expect(deep.after).toContain(TOPICS[0]);

    const quick = await switchTo("quick");

    expect(quick.saved).toMatchObject({ change: { effect: quick.effect, status: "applied" } });
    expect(quick.effect).toMatchObject({ lessonsAdded: 1 });

    expect(quick.after).toStrictEqual(deep.after);

    const core = await switchTo("essential");

    expect(core.saved).toMatchObject({ change: { effect: core.effect, status: "applied" } });
    expect(core.after).toStrictEqual(deep.after);

    const quickAgain = await switchTo("quick");

    expect(quickAgain.saved).toMatchObject({
      change: { effect: quickAgain.effect, status: "applied" },
    });

    expect(quickAgain.after).toStrictEqual(quick.after);
  });
});

describe("after an exam", () => {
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

    const proposal = foundRow(
      await db.query.planChanges.findFirst({ where: { planId: plan.id, status: "proposed" } }),
    );

    const operations = (proposal.payload as { operations: { kind: string; targetDate?: string }[] })
      .operations;

    const [nextSitting] = operations;

    expect(nextSitting).toMatchObject({ estimated: true, kind: "setNoticeDate" });
    expect(nextSitting?.targetDate?.slice(0, 4)).toBe("2027");
  });
});
