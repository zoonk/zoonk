import { prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { FREE_LESSON_LIMIT } from "../entitlements/limits";
import { oweGoalLessons } from "../follow-ups/owe-goal-lessons";
import { getPlanChangedSince } from "../plans/get-plan-changed-since";
import { parsePlanGraph } from "../plans/path/plan-state";
import { refreshGoalPath } from "../plans/refresh-goal-path";
import { startedStop } from "./_test-utils/play-stop";
import { SET_NOW, finishedSets, pick, setGoalFixture } from "./_test-utils/set-goal";
import { getGoalNext } from "./get-goal-next";
import { type GoalNext, goalNextSchema } from "./set-contract";

async function readNext(goalId: string): Promise<Extract<GoalNext, { status: "set" }>> {
  const result = await getGoalNext({ goalId });

  if (result.status !== "ready" || result.next.status !== "set") {
    throw new Error(`Expected a set, got ${JSON.stringify(result)}`);
  }

  return result.next;
}

function inDays(days: number): Date {
  return new Date(SET_NOW.getTime() + days * 24 * 60 * 60 * 1000);
}

function setClock() {
  freezeClock();
  vi.setSystemTime(SET_NOW);
}

describe(getGoalNext, () => {
  it("reads a goal's first set from its path before any set is opened, without writing", async () => {
    setClock();
    const { goal, lessons } = await setGoalFixture();
    const counts = await countDatabaseStatements(() => getGoalNext({ goalId: goal.id }));
    const next = await readNext(goal.id);

    expect(counts.writes).toBe(0);
    expect(goalNextSchema.parse(next)).toStrictEqual(next);

    expect(next).toMatchObject({
      exam: null,
      following: { lessons: 3, title: "How shares work" },
      nextKey: `lesson:${lessons[0]?.id}`,
      review: null,
      set: { kind: "lessons", title: "How shares work" },
    });

    expect(next.set.stops).toMatchObject(
      lessons
        .slice(0, 3)
        .map((lesson) => ({
          answeredShare: 0,
          blockId: null,
          canSkip: true,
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

    await expect(prisma.goalSet.count({ where: { goalId: goal.id } })).resolves.toBe(0);
  });

  it("reads an open set from its saved stops, without writing", async () => {
    setClock();
    const { goal, items, lessons } = await setGoalFixture();

    await prisma.goalSet.create({
      data: {
        goalId: goal.id,
        number: 1,
        phase: 0,
        stops: {
          create: lessons
            .slice(0, 3)
            .map((lesson, position) => ({
              finishedAt: position === 0 ? SET_NOW : null,
              key: `lesson:${lesson.id}`,
              kind: "lesson" as const,
              lessonId: lesson.id,
              planItemId: items[position]?.id,
              position,
              status: position === 0 ? ("done" as const) : ("todo" as const),
              titleSnapshot: lesson.title,
            })),
        },
        title: "How shares work",
      },
    });

    await prisma.planItem.update({ data: { status: "done" }, where: { id: items[0]?.id } });

    const counts = await countDatabaseStatements(() => getGoalNext({ goalId: goal.id }));
    const next = await readNext(goal.id);

    expect(counts.writes).toBe(0);
    expect(next.nextKey).toBe(`lesson:${lessons[1]?.id}`);
    expect(next.set.stops.map((stop) => stop.status)).toStrictEqual(["done", "todo", "todo"]);
    expect(next.set.stops[0]).toMatchObject({ answeredShare: 1, canSkip: false });
    expect(next.following).toStrictEqual({ lessons: 3, title: "How shares work" });
  });

  it("closes a later set with its practice and names the set that follows", async () => {
    setClock();

    const { goal, items } = await setGoalFixture({
      chapters: [
        { lessons: 4, title: "How shares work" },
        { lessons: 3, title: "Picking dividend payers" },
        { lessons: 3, phase: 1, title: "Living on dividends" },
      ],
    });

    await finishedSets({ count: 1, goalId: goal.id });

    const first = await readNext(goal.id);

    expect(first.set.stops.map((stop) => stop.kind)).toStrictEqual([
      "lesson",
      "lesson",
      "lesson",
      "lesson",
      "practice",
    ]);

    expect(first.set.stops.at(-1)).toMatchObject({
      key: "practice",
      minutes: null,
      questions: null,
    });

    expect(first.following).toStrictEqual({ lessons: 3, title: "Picking dividend payers" });

    await prisma.planItem.updateMany({
      data: { status: "done" },
      where: { id: { in: items.slice(0, 4).map((item) => item.id) } },
    });

    const second = await readNext(goal.id);

    expect(second.set.title).toBe("Picking dividend payers");
    expect(second.following).toStrictEqual({ lessons: 3, title: "Living on dividends" });

    expect(second.set.stops.at(-1)).toMatchObject({
      big: true,
      canSkip: true,
      key: "boss:0",
      kind: "trickster",
      planItemId: items.find((item) => item.kind === "boss" && item.phase === 0)?.id,
    });
  });

  it("counts the lessons the set that follows will hold, before they're outlined too", async () => {
    setClock();

    const { goal, items } = await setGoalFixture({
      chapters: [
        { lessons: 3, title: "How shares work" },
        { lessons: 5, title: "When ownership is diluted" },
        { lessons: 3, phase: 1, title: "How trading works" },
      ],
    });

    const later = items.slice(3, 8);

    await prisma.planItem.updateMany({
      data: { lessonId: null },
      where: { id: { in: later.map((item) => item.id) } },
    });

    await expect(readNext(goal.id)).resolves.toMatchObject({
      following: { lessons: 3, title: "When ownership is diluted" },
      set: { title: "How shares work" },
    });

    await Promise.all(
      later.map((item) =>
        prisma.planItem.update({ data: { lessonId: item.lessonId }, where: { id: item.id } }),
      ),
    );

    await prisma.planItem.updateMany({
      data: { status: "done" },
      where: { id: { in: items.slice(0, 3).map((item) => item.id) } },
    });

    // The phase has two lessons left after this set, so the set that follows holds those two.
    await expect(readNext(goal.id)).resolves.toMatchObject({
      following: { lessons: 2, title: "When ownership is diluted" },
      set: { title: "When ownership is diluted" },
    });
  });

  it("names the same set next once a set opens and after a lesson of it is finished", async () => {
    setClock();

    const { goal, items, lessons } = await setGoalFixture({
      chapters: [
        { lessons: 2, title: "How shares work" },
        { lessons: 6, title: "Picking dividend payers" },
      ],
    });

    await prisma.planItem.updateMany({
      data: { status: "done" },
      where: { id: { in: items.slice(0, 2).map((item) => item.id) } },
    });

    await startedStop({ goalId: goal.id, stopKey: `lesson:${lessons[2]?.id}` });

    // A lesson left to study in an earlier chapter, as one the learner skipped leaves it.
    await prisma.planItem.update({ data: { status: "todo" }, where: { id: items[1]?.id } });

    const opened = await readNext(goal.id);

    await refreshGoalPath({ goalId: goal.id });
    const refreshed = await readNext(goal.id);

    await prisma.planItem.update({
      data: { completedAt: SET_NOW, status: "done" },
      where: { id: items[2]?.id },
    });

    await refreshGoalPath({ goalId: goal.id });
    const studied = await readNext(goal.id);

    expect(opened.following).not.toBeNull();
    expect(refreshed.following).toStrictEqual(opened.following);
    expect(studied.following).toStrictEqual(opened.following);
  });

  it("follows only the next topic’s writer and notices it ending without a plan write", async () => {
    setClock();

    const [first, later] = await Promise.all([
      courseFixture({ outlineRunId: "slow", outlineStatus: "running" }),
      courseFixture({ outlineRunId: "later", outlineStatus: "running" }),
    ]);

    const { goal, items, plan } = await setGoalFixture({
      chapters: [{ lessons: 2, title: "One" }],
      goal: { primaryCourseId: later.id },
    });

    const graph = parsePlanGraph(plan.graph);

    const skills = graph.skills.map((skill, index) =>
      index === 0 ? { ...skill, courseIds: [first.id] } : skill,
    );

    await Promise.all([
      prisma.plan.update({ data: { graph: { ...graph, skills } }, where: { id: plan.id } }),
      prisma.planItem.updateMany({
        data: { lessonId: null },
        where: { kind: "lesson", planId: plan.id },
      }),
    ]);

    const live = new Set(["slow", "later"]);
    vi.stubGlobal("zoonkOutlineRunReader", async ({ runId }: { runId: string }) => live.has(runId));
    vi.setSystemTime(SET_NOW.getTime() + 16 * 60_000);
    const goalId = goal.id;

    await expect(getGoalNext({ goalId })).resolves.toMatchObject({
      next: { status: "preparing", writing: true },
    });

    await prisma.plan.update({ data: { lessonsAskedAt: new Date() }, where: { id: plan.id } });
    const poll = { goalId, since: Date.now() + 5000, watch: "today" as const };

    await expect(getPlanChangedSince(poll)).resolves.toMatchObject({ changed: false });

    live.delete("slow");

    await expect(getPlanChangedSince(poll)).resolves.toMatchObject({ changed: true });

    await expect(getGoalNext({ goalId })).resolves.toMatchObject({
      next: { status: "preparing", writing: false },
    });

    await prisma.planItem.update({ data: { status: "done" }, where: { id: pick(items, 0).id } });

    await expect(getGoalNext({ goalId })).resolves.toMatchObject({
      next: { status: "preparing", writing: true },
    });
  });

  it("reads preparing while the next lesson isn't outlined, and finished with its offer", async () => {
    setClock();

    const { goal, items, plan } = await setGoalFixture({
      chapters: [{ lessons: 2, title: "One" }],
    });

    await prisma.planItem.update({ data: { lessonId: null }, where: { id: items[0]?.id } });

    await expect(getGoalNext({ goalId: goal.id })).resolves.toStrictEqual({
      next: { exam: null, status: "preparing", writing: false },
      status: "ready",
    });

    vi.stubGlobal("zoonkOutlineRunReader", async () => false);
    await oweGoalLessons({ goalId: goal.id, userId: goal.userId });

    await expect(getGoalNext({ goalId: goal.id })).resolves.toMatchObject({
      next: { status: "preparing", writing: true },
    });

    await prisma.planItem.updateMany({ data: { status: "done" }, where: { planId: plan.id } });

    const counts = await countDatabaseStatements(() => getGoalNext({ goalId: goal.id }));

    expect(counts.writes).toBe(0);

    expect(counts.result).toStrictEqual({
      next: { exam: null, offer: null, status: "finished" },
      status: "ready",
    });
  });

  it("holds the challenges a goal has left as its last set, which no skip takes away", async () => {
    setClock();

    const { goal, items, plan } = await setGoalFixture({
      chapters: [
        { lessons: 1, title: "One" },
        { lessons: 1, phase: 1, title: "Two" },
      ],
    });

    await prisma.planItem.updateMany({
      data: { status: "done" },
      where: { kind: "lesson", planId: plan.id },
    });

    const next = await readNext(goal.id);
    const bosses = items.filter((item) => item.kind === "boss");

    expect(next.set).toMatchObject({ kind: "lessons", title: "Phase 1" });
    expect(next.following).toBeNull();

    expect(next.set.stops).toMatchObject(
      bosses.map((boss) => ({
        big: true,
        canSkip: false,
        key: `boss:${boss.phase}`,
        kind: "trickster",
        planItemId: boss.id,
      })),
    );
  });

  it("shows an exam's name and days left only in its last 30 days", async () => {
    setClock();
    const exam = { kind: "exam" as const, title: "Bar exam" };

    const [far, near, learn] = await Promise.all([
      setGoalFixture({ goal: { ...exam, targetDate: inDays(31) }, signIn: false }),
      setGoalFixture({ goal: { ...exam, targetDate: inDays(30) }, signIn: false }),
      setGoalFixture({ goal: { targetDate: inDays(5) }, signIn: false }),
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
    setClock();

    const { goal, items, plan } = await setGoalFixture({
      chapters: [{ lessons: 2, title: "One" }],
      goal: { kind: "exam", targetDate: inDays(12), title: "Bar exam" },
    });

    const exam = { daysLeft: 12, estimated: false, name: "Bar exam" };

    await prisma.planItem.update({ data: { lessonId: null }, where: { id: items[0]?.id } });

    await expect(getGoalNext({ goalId: goal.id })).resolves.toMatchObject({
      next: { exam, status: "preparing" },
    });

    await prisma.planItem.updateMany({ data: { status: "done" }, where: { planId: plan.id } });

    await expect(getGoalNext({ goalId: goal.id })).resolves.toMatchObject({
      next: { exam, status: "finished" },
    });
  });

  it("closes a second set with the phase's challenge only when it holds the phase's last lessons", async () => {
    setClock();

    const [short, long] = await Promise.all([
      setGoalFixture({ chapters: [{ lessons: 5, title: "Short" }], signIn: false }),
      setGoalFixture({ chapters: [{ lessons: 9, title: "Long" }], signIn: false }),
    ]);

    const studyFirstSet = async ({ goal, lessons, plan }: typeof short) => {
      await prisma.planItem.updateMany({
        data: { status: "done" },
        where: {
          lessonId: { in: lessons.slice(0, 3).map((lesson) => lesson.id) },
          planId: plan.id,
        },
      });

      await finishedSets({ count: 1, goalId: goal.id });
    };

    await Promise.all([studyFirstSet(short), studyFirstSet(long)]);

    mockSession(short.user.id);

    const boss = short.items.find((item) => item.kind === "boss");

    // The phase ends in this set, so its own challenge closes it, shown big. Its questions aren't chosen yet.
    await expect(readNext(short.goal.id)).resolves.toMatchObject({
      set: {
        stops: [
          { kind: "lesson" },
          { kind: "lesson" },
          { big: true, key: "boss:0", kind: "trickster", planItemId: boss?.id, questions: null },
        ],
      },
    });

    mockSession(long.user.id);

    // Mid-phase, a second set closes with its practice: the short fight comes with every third.
    await expect(readNext(long.goal.id)).resolves.toMatchObject({
      set: { stops: [{}, {}, {}, { big: false, key: "practice", kind: "practice" }] },
    });

    await finishedSets({ count: 1, goalId: long.goal.id });

    await prisma.planItem.updateMany({
      data: { status: "done" },
      where: {
        lessonId: { in: long.lessons.slice(3, 6).map((lesson) => lesson.id) },
        planId: long.plan.id,
      },
    });

    await expect(readNext(long.goal.id)).resolves.toMatchObject({
      set: { stops: [{}, {}, {}, { big: true, key: "boss:0", kind: "trickster" }] },
    });
  });

  it("fills a set from the next chapter and names it by the subject its lessons share", async () => {
    setClock();

    const { goal, lessons, plan, skills } = await setGoalFixture({
      chapters: [
        { lessons: 2, title: "What a share is" },
        { lessons: 2, title: "Reading a quote" },
        { lessons: 3, title: "What a bond is" },
        { lessons: 1, title: "Other things to own" },
      ],
    });

    const areaOf = new Map(skills.map((skill, index) => [skill.id, index < 4 ? "Stocks" : null]));

    await prisma.plan.update({
      data: {
        graph: {
          ...parsePlanGraph(plan.graph),
          skills: parsePlanGraph(plan.graph).skills.map((skill) => ({
            ...skill,
            area: areaOf.get(skill.skillId) ?? null,
          })),
        },
      },
      where: { id: plan.id },
    });

    const first = await readNext(goal.id);

    // Two chapters of two: the fourth lesson isn't left over alone, and both are stocks.
    expect(first.set.title).toBe("Stocks");

    expect(first.set.stops.map((stop) => stop.lessonId)).toStrictEqual(
      lessons.slice(0, 4).map((lesson) => lesson.id),
    );

    // The phase's last four lessons span two chapters with no subject in common.
    expect(first.following).toStrictEqual({ lessons: 4, title: "What a bond is" });
  });

  it("holds a new lesson once the free lesson starts are used up, never one already started", async () => {
    setClock();
    const { lessons, goal, user } = await setGoalFixture();
    const started = pick(lessons, 1);

    await prisma.usageRecord.createMany({
      data: Array.from({ length: FREE_LESSON_LIMIT }, (_, index) => ({
        countedAt: SET_NOW,
        createdAt: SET_NOW,
        kind: "lessonStart" as const,
        targetId: index === 0 ? started.id : crypto.randomUUID(),
        userId: user.id,
      })),
    });

    const next = await readNext(goal.id);

    expect(next.set.stops.slice(0, 2)).toMatchObject([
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

    expect(next.nextKey).toBe(pick(next.set.stops, 1).key);
  });

  it("answers only the goal's own learner, and only for an active goal with a plan", async () => {
    setClock();
    const { goal, plan } = await setGoalFixture();
    const other = await userFixture();

    mockSession(other.id);

    await expect(getGoalNext({ goalId: goal.id })).resolves.toStrictEqual({ status: "notFound" });

    mockSession(goal.userId);
    await prisma.planItem.deleteMany({ where: { planId: plan.id } });

    await expect(getGoalNext({ goalId: goal.id })).resolves.toStrictEqual({
      status: "planNotReady",
    });

    await prisma.goal.update({ data: { status: "paused" }, where: { id: goal.id } });

    await expect(getGoalNext({ goalId: goal.id })).resolves.toStrictEqual({
      status: "goalNotActive",
    });
  });
});
