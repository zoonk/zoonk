import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { planChangeFixture } from "@zoonk/testing/fixtures/plan-changes";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { blueprintStructure } from "../library/exams/_test-utils/exam-structure";
import { getGoalPath } from "../plans/get-goal-plan";
import { decidePathChange } from "../plans/path/decide-path-change";
import { refreshGoalPath } from "../plans/refresh-goal-path";
import {
  PATH_NOW,
  PATH_TODAY,
  PATH_ZONE,
  listItems,
  pathGoalFixture,
  pick,
} from "./_test-utils/path-goal";
import { expectStudy, playLesson, readNext, startedStop } from "./_test-utils/play-stop";
import { getGoalNext } from "./get-goal-next";
import { skipStop } from "./skip-stop";
import { startStop } from "./start-stop";

/**
 * A plan as an earlier release left it: its path saved before stages, a day whose first lesson is
 * under way and whose second was never started, a pending time change and a deadline that isn't an
 * exam's.
 */
async function earlierPlanFixture() {
  const fixture = await pathGoalFixture({
    chapters: [{ lessons: 5, title: "How shares work" }],
    goal: { targetDate: new Date("2026-12-01T00:00:00Z") },
    saved: false,
  });

  const { goal, items, lessons, plan } = fixture;

  const session = await studySessionFixture({
    goalId: goal.id,
    localDate: PATH_TODAY,
    userId: goal.userId,
  });

  const [active] = await Promise.all([
    studySessionBlockFixture({
      lessonId: pick(lessons, 0).id,
      payload: {
        planItemId: pick(items, 0).id,
        timing: { activeAt: PATH_NOW.toISOString(), elapsedMs: 0 },
      },
      position: 0,
      sessionId: session.id,
      startedAt: PATH_NOW,
      status: "active",
    }),
    studySessionBlockFixture({
      lessonId: pick(lessons, 1).id,
      payload: { planItemId: pick(items, 1).id },
      position: 1,
      sessionId: session.id,
      status: "skipped",
    }),
    planChangeFixture({
      kind: "edited",
      payload: { operations: [{ kind: "setTargetDate", targetDate: null }] },
      planId: plan.id,
      status: "proposed",
    }),
  ]);

  return { ...fixture, active, session };
}

describe("a plan an earlier release saved", () => {
  it("reads its first stage without writing, with the lesson under way", async () => {
    freezeClock(PATH_NOW);
    const { active, goal, lessons } = await earlierPlanFixture();
    const counts = await countDatabaseStatements(() => getGoalNext({ goalId: goal.id }));
    const next = expectStudy(counts.result.status === "ready" ? counts.result.next : undefined);

    expect(counts.writes).toBe(0);
    expect(next).toMatchObject({ exam: null, nextKey: `lesson:${pick(lessons, 0).id}` });
    expect(next.block).toMatchObject({ title: "How shares work" });

    expect(
      next.block.stops.map((stop) => [stop.lessonId, stop.status, stop.blockId]),
    ).toStrictEqual([
      [pick(lessons, 0).id, "active", active.id],
      [pick(lessons, 1).id, "todo", null],
    ]);

    await expect(
      db.query.plans.findFirst({ where: { goalId: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ inputsKey: null });
  });

  it("saves its path on the first start, going on with the lesson under way", async () => {
    freezeClock(PATH_NOW);
    const { active, goal, lessons, session } = await earlierPlanFixture();
    const stopKey = `lesson:${pick(lessons, 0).id}`;
    const { next, opening } = await startedStop({ goalId: goal.id, stopKey });

    expect(opening).toStrictEqual({
      blockId: active.id,
      kind: "lesson",
      lessonId: pick(lessons, 0).id,
      sessionId: session.id,
    });

    expect(next).toMatchObject({
      block: { stops: [{ status: "active" }, { status: "todo" }] },
      nextKey: stopKey,
    });

    const saved = foundRow(
      await db.query.plans.findFirst({
        where: { goalId: goal.id },
        with: { changes: true, items: { orderBy: { position: "asc" } } },
      }),
    );

    expect(saved.inputsKey).toMatch(/^stages:/u);
    expect(saved.changes.map((change) => change.status)).toStrictEqual(["replaced"]);

    expect(saved.items.flatMap((item) => item.lessonId ?? [])).toStrictEqual(
      lessons.map((lesson) => lesson.id),
    );

    await expect(refreshGoalPath({ goalId: goal.id })).resolves.toStrictEqual({
      status: "unchanged",
    });
  });

  it("starts one block on one saved path when a start, a skip and the path's refresh arrive together", async () => {
    freezeClock(PATH_NOW);
    const { goal, lessons } = await earlierPlanFixture();

    const [started, skipped] = await Promise.all([
      startStop({ goalId: goal.id, stopKey: `lesson:${pick(lessons, 1).id}`, timeZone: PATH_ZONE }),
      skipStop({ goalId: goal.id, stopKey: `lesson:${pick(lessons, 2).id}`, timeZone: PATH_ZONE }),
      refreshGoalPath({ goalId: goal.id }),
    ]);

    expect([started.status, skipped.status]).toStrictEqual(["started", "skipped"]);

    const plan = foundRow(
      await db.query.plans.findFirst({
        where: { goalId: goal.id },
        with: { items: { orderBy: { position: "asc" } } },
      }),
    );

    expect(plan.inputsKey).toMatch(/^stages:/u);

    expect(
      plan.items.flatMap((item) => (item.lessonId ? [[item.lessonId, item.status]] : [])),
    ).toStrictEqual(lessons.map(({ id }, index) => [id, index === 2 ? "skipped" : "todo"]));

    await expect(
      db.$count(
        tables.studySessionBlocks,
        matching.studySessionBlocks({
          lessonId: pick(lessons, 1).id,
          session: { goalId: goal.id },
          status: "active",
        }),
      ),
    ).resolves.toBe(1);
  });

  it("keeps its pending time change off the Plan before any write replaces it", async () => {
    freezeClock(PATH_NOW);
    const { goal } = await earlierPlanFixture();
    const read = await getGoalPath(goal.id);

    expect(read.status === "ready" ? read.plan.changes : null).toStrictEqual([]);
  });

  it("finishes the lesson the previous release started, and goes on to the next", async () => {
    freezeClock(PATH_NOW);
    const { active, chapters, goal, lessons } = await earlierPlanFixture();
    const lesson = pick(lessons, 0);

    await startedStop({ goalId: goal.id, stopKey: `lesson:${lesson.id}` });
    await playLesson({ lessonId: lesson.id, steps: chapters[0]?.rows[0]?.steps ?? [] });

    await expect(
      db.query.studySessionBlocks.findFirst({ where: { id: active.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "completed" });

    await expect(readNext(goal.id)).resolves.toMatchObject({
      nextKey: `lesson:${pick(lessons, 1).id}`,
    });
  });

  it("undoes a content change the previous release applied from its stored snapshot", async () => {
    freezeClock(PATH_NOW);
    const { goal, lessons, plan } = await earlierPlanFixture();

    await db
      .update(tables.plans)
      .set({ settings: { difficultyBias: "harder" } })
      .where(eq(tables.plans.id, plan.id));

    const current = foundRow(
      await db.query.plans.findFirst({
        where: { id: plan.id },
        with: { items: { orderBy: { position: "asc" } } },
      }),
    );

    const change = foundRow(
      await db
        .insert(tables.planChanges)
        .values({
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
        })
        .returning(),
    );

    await db
      .insert(tables.planChangeSnapshots)
      .values({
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
            phase: 0,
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
      });

    mockSession(goal.userId);

    await expect(
      decidePathChange({ changeId: change.id, decision: { status: "undone" }, goalId: goal.id }),
    ).resolves.toMatchObject({ change: { status: "undone" }, status: "updated" });

    const saved = foundRow(
      await db.query.plans.findFirst({
        where: { id: plan.id },
        with: { items: { orderBy: { position: "asc" } } },
      }),
    );

    expect(saved.inputsKey).toMatch(/^stages:/u);
    expect(saved.settings).toMatchObject({ difficultyBias: "standard" });

    expect(
      saved.items.flatMap((item) => (item.kind === "lesson" ? [item.lessonId] : [])),
    ).toStrictEqual(lessons.map((lesson) => lesson.id));
  });

  it("reads an exam's plan before the exam has words in the learner's language", async () => {
    freezeClock(PATH_NOW);
    const citation = { passage: "Língua Estrangeira", sourceId: "notice" };
    const option = { choiceGroup: "Língua Estrangeira", citation, questions: 5, topics: [] };

    const blueprint = await examBlueprintFixture({
      language: "pt",
      structure: blueprintStructure({
        subjects: [
          { ...option, name: "Língua Inglesa", weight: null },
          { ...option, name: "Língua Espanhola", weight: null },
        ],
      }),
    });

    const { goal } = await pathGoalFixture({
      goal: { examBlueprintId: blueprint.id, kind: "exam", language: "en" },
      saved: false,
    });

    const read = await getGoalPath(goal.id);

    expect(read.status === "ready" ? read.plan.examChoices[0]?.options : null).toMatchObject([
      { name: "Língua Inglesa" },
      { name: "Língua Espanhola" },
    ]);
  });
});

describe("a goal set up before its first lesson was saved", () => {
  it("opens on the lesson its learner began deep in the plan, while it waits to be written again", async () => {
    freezeClock(PATH_NOW);

    const { goal, plan } = await pathGoalFixture({
      chapters: [
        { lessons: 5, title: "Reading a balance sheet" },
        { lessons: 5, title: "Cash flow basics" },
        { lessons: 5, title: "Valuing a company" },
      ],
    });

    const items = await listItems(plan.id);
    const lessonItems = items.filter((item) => item.kind === "lesson");
    const begun = pick(lessonItems, 11);
    const begunKey = `lesson:${begun.lessonId}`;

    const session = await studySessionFixture({
      goalId: goal.id,
      localDate: new Date("2026-09-01T00:00:00Z"),
      userId: goal.userId,
    });

    await Promise.all([
      studySessionBlockFixture({
        lessonId: begun.lessonId,
        payload: { planItemId: begun.id },
        position: 0,
        sessionId: session.id,
        startedAt: new Date("2026-09-01T12:00:00Z"),
        status: "active",
      }),
      ...[12, 13].map((index, position) =>
        studySessionBlockFixture({
          lessonId: pick(lessonItems, index).lessonId,
          payload: { planItemId: pick(lessonItems, index).id },
          position: position + 1,
          sessionId: session.id,
          status: "skipped",
        }),
      ),
    ]);

    await refreshGoalPath({ goalId: goal.id });

    await expect(readNext(goal.id)).resolves.not.toMatchObject({ nextKey: begunKey });

    await Promise.all([
      db
        .update(tables.lessons)
        .set({ contentStatus: "pending", specStatus: "pending" })
        .where(eq(tables.lessons.id, begun.lessonId ?? "")),
      db
        .update(tables.goals)
        .set({
          openingLessonId: begun.lessonId,
          openingStartedAt: new Date("2026-09-01T12:00:00Z"),
        })
        .where(eq(tables.goals.id, goal.id)),
    ]);

    await refreshGoalPath({ goalId: goal.id });

    await expect(readNext(goal.id)).resolves.toMatchObject({ nextKey: begunKey });
  });
});
