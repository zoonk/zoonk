import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockGuestSession, mockSession } from "../_test-utils/mock-session";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { FREE_LESSON_LIMIT } from "../entitlements/limits";
import { oweGoalLessons } from "../follow-ups/owe-goal-lessons";
import { getPlanChangedSince } from "../plans/get-plan-changed-since";
import { parsePlanGraph } from "../plans/path/plan-state";
import { refreshGoalPath } from "../plans/refresh-goal-path";
import { PATH_NOW, pathGoalFixture, pick, settleItems } from "./_test-utils/path-goal";
import { readNext } from "./_test-utils/play-stop";
import { getGoalNext } from "./get-goal-next";
import { goalNextSchema } from "./goal-next-contract";

function inDays(days: number): Date {
  return new Date(PATH_NOW.getTime() + days * 24 * 60 * 60 * 1000);
}

describe(getGoalNext, () => {
  it("reads the stage at hand and the one that follows from the path, without writing", async () => {
    freezeClock(PATH_NOW);
    const { goal, lessons } = await pathGoalFixture();
    const counts = await countDatabaseStatements(() => getGoalNext({ goalId: goal.id }));
    const next = await readNext(goal.id);

    expect(counts.writes).toBe(0);
    expect(goalNextSchema.parse(next)).toStrictEqual(next);

    expect(next).toMatchObject({
      block: { kind: "lessons", subject: null, title: "How shares work" },
      exam: null,
      following: null,
      nextKey: `lesson:${lessons[0]?.id}`,
      returning: null,
      review: null,
      stage: { end: null, lessonsDone: 0, lessonsTotal: 2, number: 1 },
    });

    expect(next.block.stops).toMatchObject(
      lessons
        .slice(0, 2)
        .map((lesson) => ({
          answeredShare: 0,
          blockId: null,
          canSkip: true,
          closes: null,
          key: `lesson:${lesson.id}`,
          kind: "lesson",
          lessonId: lesson.id,
          minutes: null,
          status: "todo",
          summary: lesson.description,
          title: lesson.title,
          wait: null,
        })),
    );
  });

  it("reads the same stops for a plan saved before stages, which the first write saves", async () => {
    freezeClock(PATH_NOW);
    const { goal, plan } = await pathGoalFixture({ saved: false });
    const before = await readNext(goal.id);

    expect(before.block.stops.map(({ key }) => key)).toHaveLength(2);

    await refreshGoalPath({ goalId: goal.id });

    const after = await readNext(goal.id);

    expect(after.nextKey).toBe(before.nextKey);

    expect(after.stage).toStrictEqual(before.stage);

    expect(after.block.stops.map(({ key }) => key)).toStrictEqual(
      before.block.stops.map(({ key }) => key),
    );

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toMatchObject({ inputsKey: expect.stringMatching(/^stages:/u) });
  });

  it("has the Trickster after the third stage, then goes on to the next one", async () => {
    freezeClock(PATH_NOW);

    const { goal, items } = await pathGoalFixture({
      chapters: [
        { lessons: 9, title: "Long" },
        { lessons: 9, title: "Next" },
      ],
    });

    const fight = foundRow(items.find(({ kind }) => kind === "boss"));

    await settleItems({
      ids: items.flatMap(({ id, position }) => (position < fight.position ? [id] : [])),
    });

    const ending = await readNext(goal.id);

    expect(ending).toMatchObject({
      following: { lessons: 3, title: "Next" },
      nextKey: "boss:3",
      stage: {
        end: { kind: "trickster", planItemId: fight.id, state: "todo", stopKey: "boss:3" },
        lessonsDone: 3,
        lessonsTotal: 3,
        number: 3,
      },
    });

    expect(ending.block.stops.at(-1)).toMatchObject({
      closes: "stage",
      key: "boss:3",
      kind: "trickster",
      planItemId: fight.id,
      stage: 3,
    });

    await settleItems({ ids: [fight.id] });

    await expect(readNext(goal.id)).resolves.toMatchObject({
      block: { title: "Next" },
      following: null,
      stage: { end: null, lessonsDone: 0, lessonsTotal: 3, number: 4 },
    });
  });

  it("counts the lessons the stage that follows will hold, before they're outlined too", async () => {
    freezeClock(PATH_NOW);

    const { goal, items } = await pathGoalFixture({
      chapters: [
        { lessons: 2, title: "How shares work" },
        { lessons: 2, title: "When ownership is diluted" },
      ],
    });

    await db
      .update(tables.planItems)
      .set({ chapterId: null, lessonId: null, lessons: 3 })
      .where(eq(tables.planItems.id, pick(items, 2).id));

    await db.delete(tables.planItems).where(eq(tables.planItems.id, pick(items, 3).id));

    await expect(readNext(goal.id)).resolves.toMatchObject({
      block: { title: "How shares work" },
      following: { lessons: 3 },
    });
  });

  it("follows only the next topic’s writer and notices it ending without a plan write", async () => {
    freezeClock(PATH_NOW);

    const [first, later] = await Promise.all([
      courseFixture({ outlineRunId: "slow", outlineStatus: "running" }),
      courseFixture({ outlineRunId: "later", outlineStatus: "running" }),
    ]);

    const { goal, items, plan } = await pathGoalFixture({
      chapters: [{ lessons: 2, title: "One" }],
      goal: { primaryCourseId: later.id },
    });

    const graph = parsePlanGraph(plan.graph);

    const skills = graph.skills.map((skill, index) =>
      index === 0 ? { ...skill, courseIds: [first.id] } : skill,
    );

    await Promise.all([
      db
        .update(tables.plans)
        .set({ graph: { ...graph, skills } })
        .where(eq(tables.plans.id, plan.id)),
      db
        .update(tables.planItems)
        .set({ lessonId: null })
        .where(matching.planItems({ kind: "lesson", planId: plan.id })),
    ]);

    const live = new Set(["slow", "later"]);
    vi.stubGlobal("zoonkOutlineRunReader", async ({ runId }: { runId: string }) => live.has(runId));
    vi.setSystemTime(PATH_NOW.getTime() + 16 * 60_000);
    const goalId = goal.id;

    await expect(getGoalNext({ goalId })).resolves.toMatchObject({
      next: { status: "preparing", writing: true },
    });

    await db
      .update(tables.plans)
      .set({ lessonsAskedAt: new Date() })
      .where(eq(tables.plans.id, plan.id));

    const poll = { goalId, since: Date.now() + 5000, watch: "today" as const };

    await expect(getPlanChangedSince(poll)).resolves.toMatchObject({ changed: false });

    live.delete("slow");

    await expect(getPlanChangedSince(poll)).resolves.toMatchObject({ changed: true });

    await expect(getGoalNext({ goalId })).resolves.toMatchObject({
      next: { status: "preparing", writing: false },
    });

    await db
      .update(tables.planItems)
      .set({ status: "done" })
      .where(eq(tables.planItems.id, pick(items, 0).id));

    await expect(getGoalNext({ goalId })).resolves.toMatchObject({
      next: { status: "preparing", writing: true },
    });
  });

  it("reads preparing while the next lesson isn't outlined, and finished with its offer", async () => {
    freezeClock(PATH_NOW);

    const { goal, items, plan } = await pathGoalFixture({
      chapters: [{ lessons: 2, title: "One" }],
    });

    await db
      .update(tables.planItems)
      .set({ lessonId: null })
      .where(eq(tables.planItems.id, foundRow(items[0]).id));

    await expect(getGoalNext({ goalId: goal.id })).resolves.toStrictEqual({
      next: {
        datedMock: null,
        exam: null,
        mistakes: null,
        stage: { end: expect.any(Object), lessonsDone: 0, lessonsTotal: 2, number: 1 },
        status: "preparing",
        writing: false,
      },
      status: "ready",
    });

    vi.stubGlobal("zoonkOutlineRunReader", async () => false);

    await db.transaction((tx) => oweGoalLessons({ db: tx, goalId: goal.id, userId: goal.userId }));

    await expect(getGoalNext({ goalId: goal.id })).resolves.toMatchObject({
      next: { status: "preparing", writing: true },
    });

    await db
      .update(tables.planItems)
      .set({ status: "done" })
      .where(eq(tables.planItems.planId, plan.id));

    const counts = await countDatabaseStatements(() => getGoalNext({ goalId: goal.id }));

    expect(counts.writes).toBe(0);

    expect(counts.result).toStrictEqual({
      next: {
        datedMock: null,
        exam: null,
        fights: [],
        mistakes: null,
        offer: null,
        returning: null,
        status: "finished",
      },
      status: "ready",
    });
  });

  it("is finished with a lost fight still open to win, which its answer lists", async () => {
    freezeClock(PATH_NOW);

    const { goal, items } = await pathGoalFixture({ chapters: [{ lessons: 2, title: "One" }] });
    const fight = pick(items, items.length - 1);

    await settleItems({ ids: items.slice(0, -1).map(({ id }) => id) });
    await settleItems({ ids: [fight.id], status: "skipped" });

    await expect(getGoalNext({ goalId: goal.id })).resolves.toMatchObject({
      next: { fights: [{ planItemId: fight.id }], offer: null, status: "finished" },
    });

    await settleItems({ ids: [fight.id] });

    await expect(getGoalNext({ goalId: goal.id })).resolves.toMatchObject({
      next: { fights: [], status: "finished" },
    });
  });

  it("shows an exam's name and days left only in its last 30 days", async () => {
    freezeClock(PATH_NOW);
    const exam = { kind: "exam" as const, title: "Bar exam" };

    const [far, near, learn] = await Promise.all([
      pathGoalFixture({ goal: { ...exam, targetDate: inDays(31) }, signIn: false }),
      pathGoalFixture({ goal: { ...exam, targetDate: inDays(30) }, signIn: false }),
      pathGoalFixture({ goal: { targetDate: inDays(5) }, signIn: false }),
    ]);

    mockSession(far.user.id);

    await expect(readNext(far.goal.id)).resolves.toMatchObject({ exam: null });

    mockSession(near.user.id);

    await expect(readNext(near.goal.id)).resolves.toMatchObject({
      exam: { daysLeft: 30, estimated: false, name: "Bar exam" },
    });

    mockSession(learn.user.id);

    await expect(readNext(learn.goal.id)).resolves.toMatchObject({ exam: null });
  });

  it("keeps the exam's line while its next lessons are prepared and once every lesson is done", async () => {
    freezeClock(PATH_NOW);

    const { goal, items, plan } = await pathGoalFixture({
      chapters: [{ lessons: 2, title: "One" }],
      goal: { kind: "exam", targetDate: inDays(12), title: "Bar exam" },
    });

    const exam = { daysLeft: 12, estimated: false, name: "Bar exam" };

    await db
      .update(tables.planItems)
      .set({ lessonId: null })
      .where(eq(tables.planItems.id, foundRow(items[0]).id));

    await expect(getGoalNext({ goalId: goal.id })).resolves.toMatchObject({
      next: { exam, status: "preparing" },
    });

    await db
      .update(tables.planItems)
      .set({ status: "done" })
      .where(eq(tables.planItems.planId, plan.id));

    await expect(getGoalNext({ goalId: goal.id })).resolves.toMatchObject({
      next: { exam, status: "finished" },
    });
  });

  it("holds a new lesson in its place once the free lesson starts are used up, never one already started", async () => {
    freezeClock(PATH_NOW);
    const { lessons, goal, user } = await pathGoalFixture();
    const started = pick(lessons, 1);

    await db
      .insert(tables.usageRecords)
      .values(
        Array.from({ length: FREE_LESSON_LIMIT }, (_, index) => ({
          countedAt: PATH_NOW,
          createdAt: PATH_NOW,
          kind: "lessonStart" as const,
          targetId: index === 0 ? started.id : crypto.randomUUID(),
          userId: user.id,
        })),
      );

    const next = await readNext(goal.id);

    expect(next.block.stops.slice(0, 2)).toMatchObject([
      {
        hold: {
          limit: { limit: FREE_LESSON_LIMIT, resource: "lessonStart", tier: "free" },
          status: "limitReached",
        },
        lessonId: pick(lessons, 0).id,
        status: "todo",
      },
      { hold: null, lessonId: started.id, status: "todo" },
    ]);

    expect(next.nextKey).toBe(pick(next.block.stops, 0).key);
  });

  it("never holds the lesson written for a guest as their fifth", async () => {
    freezeClock(PATH_NOW);
    const { lessons, goal, user } = await pathGoalFixture();
    const written = pick(lessons, 0);

    await Promise.all([
      db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, user.id)),
      usageRecordsFixture({ count: 4, createdAt: PATH_NOW, userId: user.id }),
      db
        .insert(tables.usageRecords)
        .values({
          createdAt: PATH_NOW,
          generated: true,
          kind: "lessonStart",
          targetId: written.id,
          userId: user.id,
        }),
    ]);

    mockGuestSession(user.id);

    const { block } = await readNext(goal.id);

    expect(block.stops.slice(0, 2)).toMatchObject([
      { hold: null, lessonId: written.id },
      { hold: { limit: { tier: "guest" } } },
    ]);
  });

  it("answers only the goal's own learner, and only for an active goal with a plan", async () => {
    freezeClock(PATH_NOW);
    const { goal, plan } = await pathGoalFixture();
    await signInLearner();

    await expect(getGoalNext({ goalId: goal.id })).resolves.toStrictEqual({ status: "notFound" });

    mockSession(goal.userId);
    await db.delete(tables.planItems).where(eq(tables.planItems.planId, plan.id));

    await expect(getGoalNext({ goalId: goal.id })).resolves.toStrictEqual({
      status: "planNotReady",
    });

    await db.update(tables.goals).set({ status: "paused" }).where(eq(tables.goals.id, goal.id));

    await expect(getGoalNext({ goalId: goal.id })).resolves.toStrictEqual({
      status: "goalNotActive",
    });
  });
});
