import { prisma } from "@zoonk/db";
import { planChangeFixture } from "@zoonk/testing/fixtures/goals";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { decidePathChange } from "../plans/decide-plan-change";
import { getGoalPath } from "../plans/get-goal-plan";
import { refreshGoalPath } from "../plans/refresh-goal-path";
import { expectSet, playLesson, startedStop } from "./_test-utils/play-stop";
import {
  SET_NOW,
  SET_TODAY,
  SET_ZONE,
  findOpenSet,
  pick,
  setGoalFixture,
} from "./_test-utils/set-goal";
import { getGoalNext } from "./get-goal-next";
import { skipStop } from "./skip-stop";
import { startStop } from "./start-stop";

function setClock() {
  freezeClock();
  vi.setSystemTime(SET_NOW);
}

/**
 * A plan as the previous release left it: laid out on dates, with a lesson set aside for time, a
 * day whose first lesson is under way and whose second was never started, a pending time change
 * and a deadline that isn't an exam's.
 */
async function datedPlanFixture() {
  const fixture = await setGoalFixture({
    chapters: [{ lessons: 5, title: "How shares work" }],
    goal: { targetDate: new Date("2026-12-01T00:00:00Z") },
    inputsKey: null,
  });

  const { goal, items, lessons, plan } = fixture;

  await Promise.all(
    items.map((item, index) =>
      prisma.planItem.update({
        data: {
          scheduledFor: new Date(SET_TODAY.getTime() + index * 24 * 60 * 60 * 1000),
          ...(index === 2 && { status: "skipped" as const }),
        },
        where: { id: item.id },
      }),
    ),
  );

  const session = await studySessionFixture({
    goalId: goal.id,
    localDate: SET_TODAY,
    startedAt: SET_NOW,
    status: "active",
    userId: goal.userId,
  });

  const [active] = await Promise.all([
    studySessionBlockFixture({
      lessonId: pick(lessons, 0).id,
      payload: {
        planItemId: pick(items, 0).id,
        timing: { activeAt: SET_NOW.toISOString(), elapsedMs: 0 },
      },
      position: 0,
      sessionId: session.id,
      startedAt: SET_NOW,
      status: "active",
    }),
    studySessionBlockFixture({
      lessonId: pick(lessons, 1).id,
      payload: { planItemId: pick(items, 1).id },
      position: 1,
      sessionId: session.id,
      status: "pending",
    }),
    planChangeFixture({
      kind: "edited",
      payload: { operations: [{ kind: "setDailyMinutes", minutes: 30 }] },
      planId: plan.id,
      status: "proposed",
    }),
  ]);

  return { ...fixture, active, session };
}

function owedPath(goalId: string) {
  return prisma.followUp.count({
    where: { input: { equals: goalId, path: ["goalId"] }, kind: "refreshPath" },
  });
}

describe("a plan the previous release laid out on dates", () => {
  it("reads its next set in order without writing, with the lesson under way and the one set aside", async () => {
    setClock();
    const { active, goal, lessons } = await datedPlanFixture();
    const counts = await countDatabaseStatements(() => getGoalNext({ goalId: goal.id }));
    const next = expectSet(counts.result.status === "ready" ? counts.result.next : undefined);

    expect(counts.writes).toBe(0);
    expect(next).toMatchObject({ exam: null, nextKey: `lesson:${pick(lessons, 0).id}` });
    expect(next.set).toMatchObject({ id: null, title: "How shares work" });

    expect(next.set.stops.map((stop) => [stop.lessonId, stop.status, stop.blockId])).toStrictEqual([
      [pick(lessons, 0).id, "active", active.id],
      [pick(lessons, 1).id, "todo", null],
      [pick(lessons, 2).id, "todo", null],
    ]);

    await expect(
      prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
    ).resolves.toMatchObject({ inputsKey: null });
  });

  it("goes on with the lesson under way, owes the path on the first start, and keeps its set through the refresh", async () => {
    setClock();
    const { active, goal, lessons, session } = await datedPlanFixture();
    const stopKey = `lesson:${pick(lessons, 0).id}`;

    await expect(owedPath(goal.id)).resolves.toBe(0);

    const { opening } = await startedStop({ goalId: goal.id, setId: null, stopKey });

    expect(opening).toStrictEqual({
      blockId: active.id,
      kind: "lesson",
      lessonId: pick(lessons, 0).id,
      sessionId: session.id,
    });

    await expect(owedPath(goal.id)).resolves.toBe(1);

    const before = await findOpenSet(goal.id);

    await expect(refreshGoalPath({ goalId: goal.id })).resolves.toStrictEqual({
      status: "refreshed",
    });

    const saved = await prisma.plan.findUniqueOrThrow({
      include: { changes: true, items: { orderBy: { position: "asc" } } },
      where: { goalId: goal.id },
    });

    const path = saved.items.flatMap((item) => (item.kind === "lesson" ? [item.lessonId] : []));

    expect(saved.inputsKey).toMatch(/^path:/u);
    expect(saved.changes.map((change) => change.status)).toStrictEqual(["replaced"]);
    expect(path).toStrictEqual(lessons.map((lesson) => lesson.id));

    expect(
      saved.items.filter((item) => item.kind === "lesson").map((item) => item.status),
    ).toStrictEqual(Array.from({ length: 5 }, () => "todo"));

    await expect(findOpenSet(goal.id)).resolves.toStrictEqual(before);

    const after = await getGoalNext({ goalId: goal.id });

    expect(expectSet(after.status === "ready" ? after.next : undefined)).toMatchObject({
      nextKey: stopKey,
      set: {
        id: before?.id,
        stops: [{ status: "active" }, { status: "todo" }, { status: "todo" }],
      },
    });
  });

  it("owes the path on a first skip too", async () => {
    setClock();
    const { goal, lessons } = await datedPlanFixture();

    await expect(
      skipStop({
        goalId: goal.id,
        setId: null,
        stopKey: `lesson:${pick(lessons, 1).id}`,
        timeZone: SET_ZONE,
      }),
    ).resolves.toMatchObject({ status: "skipped" });

    await expect(owedPath(goal.id)).resolves.toBe(1);
  });

  it("opens one set whose lessons stay on the path when a start and the path's refresh arrive together", async () => {
    setClock();
    const { goal, lessons } = await datedPlanFixture();

    const [started] = await Promise.all([
      startStop({
        goalId: goal.id,
        setId: null,
        stopKey: `lesson:${pick(lessons, 1).id}`,
        timeZone: SET_ZONE,
      }),
      refreshGoalPath({ goalId: goal.id }),
    ]);

    const [sets, plan] = await Promise.all([
      prisma.goalSet.findMany({ include: { stops: true }, where: { goalId: goal.id } }),
      prisma.plan.findUniqueOrThrow({
        include: { items: { orderBy: { position: "asc" } } },
        where: { goalId: goal.id },
      }),
    ]);

    const onPath = new Set(plan.items.flatMap((item) => item.lessonId ?? []));

    expect(started.status).toBe("started");
    expect(sets).toHaveLength(1);
    expect(plan.inputsKey).toMatch(/^path:/u);

    expect(pick(sets, 0).stops.every((stop) => stop.lessonId && onPath.has(stop.lessonId))).toBe(
      true,
    );

    expect(plan.items.slice(0, 3).map((item) => item.lessonId)).toStrictEqual(
      lessons.slice(0, 3).map((lesson) => lesson.id),
    );
  });

  it("keeps its pending time change off the Plan before any write replaces it", async () => {
    setClock();
    const { goal } = await datedPlanFixture();
    const read = await getGoalPath(goal.id);

    expect(read.status === "ready" ? read.plan.changes : null).toStrictEqual([]);
  });

  it("finishes the lesson the previous release started, and the set goes on to the next", async () => {
    setClock();
    const { active, chapters, goal, lessons } = await datedPlanFixture();
    const lesson = pick(lessons, 0);

    await startedStop({ goalId: goal.id, setId: null, stopKey: `lesson:${lesson.id}` });
    await playLesson({ lessonId: lesson.id, steps: chapters[0]?.rows[0]?.steps ?? [] });

    await expect(
      prisma.studySessionBlock.findUniqueOrThrow({ where: { id: active.id } }),
    ).resolves.toMatchObject({ status: "completed" });

    const after = await getGoalNext({ goalId: goal.id });

    expect(expectSet(after.status === "ready" ? after.next : undefined).nextKey).toBe(
      `lesson:${pick(lessons, 1).id}`,
    );
  });

  it("undoes a content change the previous release applied from its stored snapshot", async () => {
    setClock();
    const { goal, items, lessons, plan } = await datedPlanFixture();

    const current = await prisma.plan.update({
      data: { settings: { difficultyBias: "harder" } },
      include: { items: { orderBy: { position: "asc" } } },
      where: { id: plan.id },
    });

    const change = await prisma.planChange.create({
      data: {
        kind: "edited",
        payload: {
          effect: { endDateAfter: null, endDateBefore: null, lessonsAdded: 0, lessonsRemoved: 0 },
          operations: [{ bias: "harder", kind: "setDifficultyBias" }],
          source: "learner",
          todaySession: "unchanged",
          versionAfter: current.version,
        },
        planId: plan.id,
        reason: "",
        status: "applied",
      },
    });

    await prisma.planChangeSnapshot.create({
      data: {
        changeId: change.id,
        plan: {
          coveredShare: 0.8,
          estimateHours: 3,
          inputsKey: null,
          items: current.items.map((item) => ({
            chapterId: item.chapterId,
            completedAt: null,
            facts: null,
            id: item.id,
            kind: item.kind,
            lessonId: item.lessonId,
            lessons: item.lessons,
            minutes: 4,
            phase: item.phase,
            scheduledFor: "2026-09-30",
            skillId: item.skillId,
            status: item.status,
            titleSnapshot: item.titleSnapshot,
          })),
          phases: [],
          sourceSkillIds: [],
          state: {
            goal: { dailyMinutes: 30, targetDate: "2026-12-01" },
            graph: current.graph,
            settings: { difficultyBias: "standard" },
          },
          summary: null,
          todaySession: null,
        },
      },
    });

    mockSession(goal.userId);

    await expect(
      decidePathChange({ changeId: change.id, decision: { status: "undone" }, goalId: goal.id }),
    ).resolves.toMatchObject({ change: { status: "undone" }, status: "updated" });

    const saved = await prisma.plan.findUniqueOrThrow({
      include: { items: { orderBy: { position: "asc" } } },
      where: { id: plan.id },
    });

    expect(saved.inputsKey).toMatch(/^path:/u);
    expect(saved.settings).toMatchObject({ difficultyBias: "standard" });

    expect(
      saved.items.flatMap((item) => (item.kind === "lesson" ? [item.lessonId] : [])),
    ).toStrictEqual(lessons.map((lesson) => lesson.id));

    expect(items).toHaveLength(saved.items.length);
  });

  it("reads an exam's plan before the exam has words in the learner's language", async () => {
    setClock();
    const citation = { passage: "Língua Estrangeira", sourceId: "notice" };
    const option = { choiceGroup: "Língua Estrangeira", citation, questions: 5, topics: [] };

    const blueprint = await examBlueprintFixture({
      language: "pt",
      structure: {
        formats: [],
        mock: null,
        rules: [],
        subjects: [
          { ...option, name: "Língua Inglesa", weight: null },
          { ...option, name: "Língua Espanhola", weight: null },
        ],
      },
    });

    const { goal } = await setGoalFixture({
      goal: { examBlueprintId: blueprint.id, kind: "exam", language: "en" },
      inputsKey: null,
    });

    const read = await getGoalPath(goal.id);

    expect(read.status === "ready" ? read.plan.examChoices[0]?.options : null).toMatchObject([
      { name: "Língua Inglesa" },
      { name: "Língua Espanhola" },
    ]);
  });
});
