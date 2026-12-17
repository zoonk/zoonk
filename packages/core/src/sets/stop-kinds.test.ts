import { prisma } from "@zoonk/db";
import { planItemFixture } from "@zoonk/testing/fixtures/goals";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { CGU } from "../exams/mocks/_test-utils/cgu-written";
import { finishAndSettle } from "../exams/mocks/_test-utils/settle-handed-in";
import { settleConversation } from "../language/conversations/_utils/settle-conversation";
import { changeGoalPath } from "../plans/change-goal-plan";
import { readOpenPathLessonStates } from "../plans/path/open-lesson-states";
import { catchUpMockReplan } from "../plans/replan-after-mock";
import { readBlockPayload } from "../sessions/block-payload";
import { expectSet, playBlock, playLesson, readSetId, startedStop } from "./_test-utils/play-stop";
import {
  SET_NOW,
  SET_TODAY,
  SET_ZONE,
  findOpenSet,
  finishedSets,
  pick,
  setGoalFixture,
} from "./_test-utils/set-goal";
import { writeOpenLessonStates } from "./_utils/open-lesson-states";
import { deferMock } from "./defer-mock";
import { ensureOpenSetFor } from "./ensure-open-set-for";
import { getGoalNext } from "./get-goal-next";
import { requestSetQuestionsFor } from "./set-questions";
import { skipStop } from "./skip-stop";
import { startStop } from "./start-stop";
import { deferMockBodySchema } from "./stop-action-contract";

function setClock() {
  freezeClock();
  vi.setSystemTime(SET_NOW);
}

async function readNext(goalId: string) {
  const result = await getGoalNext({ goalId });
  return expectSet(result.status === "ready" ? result.next : undefined);
}

/** A plan write that marks lessons known, holds one back or brings one back tells the open set. */
function writePlanItem({
  goalId,
  id,
  status,
}: {
  goalId: string;
  id: string;
  status: "skipped" | "testedOut" | "todo";
}) {
  return prisma.$transaction(async (tx) => {
    await tx.planItem.update({ data: { status }, where: { id } });

    await writeOpenLessonStates(tx, {
      goalId,
      lessons: await readOpenPathLessonStates(tx, goalId),
    });
  });
}

function readLessonStory(finished: Awaited<ReturnType<typeof playLesson>>) {
  const story = finished.status === "completed" ? finished.completion.studyBlock?.story : undefined;

  if (!story) {
    throw new Error("Expected the lesson's completion to carry its story");
  }

  return story;
}

describe("a lesson a test finds known", () => {
  it("leaves the open set as known, counts for its meter and nothing else, and comes back on undo", async () => {
    setClock();
    const { chapters, goal, items, lessons } = await setGoalFixture();
    const rows = pick(chapters, 0).rows;
    const [first, second, third] = lessons.slice(0, 3).map((lesson) => lesson.id);
    const known = { goalId: goal.id, id: pick(items, 1).id };
    const opened = await startedStop({ goalId: goal.id, stopKey: `lesson:${first}` });
    const setId = opened.next.set.id;

    await playLesson({ lessonId: pick(lessons, 0).id, steps: pick(rows, 0).steps });
    await writePlanItem({ ...known, status: "testedOut" });

    const marked = await readNext(goal.id);

    expect(marked.set.stops.map((stop) => stop.status)).toStrictEqual(["done", "known", "todo"]);
    expect(marked.set.stops[1]).toMatchObject({ answeredShare: 1, blockId: null, canSkip: false });
    expect(marked.nextKey).toBe(`lesson:${third}`);

    await writePlanItem({ ...known, status: "todo" });

    const undone = await readNext(goal.id);

    expect(undone.set.stops.map((stop) => stop.status)).toStrictEqual(["done", "todo", "todo"]);
    expect(undone.nextKey).toBe(`lesson:${second}`);

    await writePlanItem({ ...known, status: "skipped" });

    const held = await readNext(goal.id);

    expect(held.set.stops.map((stop) => stop.status)).toStrictEqual(["done", "skipped", "todo"]);

    await prisma.goalSetStop.updateMany({
      data: { status: "todo" },
      where: { setId: setId ?? "", status: "skipped" },
    });

    await writePlanItem({ ...known, status: "testedOut" });
    await startedStop({ goalId: goal.id, setId, stopKey: `lesson:${third}` });

    const finished = await playLesson({
      lessonId: pick(lessons, 2).id,
      steps: pick(rows, 2).steps,
    });

    const earned = await prisma.studySessionBlock.aggregate({
      _sum: { brainPower: true },
      where: { session: { goalId: goal.id } },
    });

    expect(readLessonStory(finished).beats.at(-1)).toMatchObject({
      brainPower: earned._sum.brainPower,
      kind: "setDone",
      lessonsDone: 2,
      stops: [
        { kind: "lesson", status: "done" },
        { kind: "lesson", status: "known" },
        { kind: "lesson", status: "done" },
      ],
    });

    await expect(findOpenSet(goal.id)).resolves.toMatchObject({ number: 2 });
  });
});

describe("a set's fight", () => {
  it("builds the Trickster's short fight from what the last sets taught when its stop starts", async () => {
    setClock();
    const fixture = await setGoalFixture({ chapters: [{ lessons: 7, title: "How shares work" }] });
    const { chapters, goal, lessons, skills } = fixture;

    await finishedSets({ count: 2, goalId: goal.id });

    const next = await readNext(goal.id);
    const keys = lessons.slice(0, 3).map((lesson) => `lesson:${lesson.id}`);

    expect(next.set.stops.map((stop) => stop.key)).toStrictEqual([...keys, "trickster"]);
    expect(next.set.stops.at(-1)).toMatchObject({ big: false, kind: "trickster", questions: 5 });

    for (const [index, stopKey] of keys.entries()) {
      // oxlint-disable-next-line no-await-in-loop -- One lesson at a time, as a learner plays them.
      await startedStop({ goalId: goal.id, setId: next.set.id, stopKey });

      // oxlint-disable-next-line no-await-in-loop -- One lesson at a time, as a learner plays them.
      await playLesson({
        lessonId: pick(lessons, index).id,
        steps: pick(pick(chapters, 0).rows, index).steps,
      });
    }

    const { opening, stop } = await startedStop({
      goalId: goal.id,
      setId: next.set.id,
      stopKey: "trickster",
    });

    const block = await prisma.studySessionBlock.findUniqueOrThrow({
      where: { id: opening.kind === "checkpoint" ? opening.blockId : "" },
    });

    const payload = readBlockPayload(block);

    expect(block).toMatchObject({ kind: "checkpoint", status: "active" });
    expect(stop).toMatchObject({ kind: "trickster", questions: 5, status: "active" });
    expect(payload.checkpoint).toMatchObject({ kind: "weekly", weeklyActivity: "trickster" });
    expect(payload.planItemId).toBeNull();
    expect(payload.itemIds).toHaveLength(5);

    expect(payload.skillIds.toSorted()).toStrictEqual(
      skills
        .slice(0, 3)
        .map((skill) => skill.id)
        .toSorted(),
    );

    await playBlock({ blockId: block.id, sessionId: block.sessionId });

    await expect(findOpenSet(goal.id)).resolves.toMatchObject({ number: 4 });

    const [fight, earned] = await Promise.all([
      prisma.studySessionBlock.findUniqueOrThrow({ where: { id: block.id } }),
      prisma.studySessionBlock.aggregate({
        _sum: { brainPower: true },
        where: { session: { goalId: goal.id } },
      }),
    ]);

    expect(fight.brainPower).toBeGreaterThan(0);

    expect(fight).toMatchObject({
      payload: { storyFacts: { finishedSet: { brainPower: earned._sum.brainPower } } },
    });
  });

  it("serves a phase's challenge as its plan item, and keeps one that wasn't won for the goal's last set", async () => {
    setClock();

    const { goal, items, lessons } = await setGoalFixture({
      chapters: [
        { lessons: 1, title: "One" },
        { lessons: 1, phase: 1, title: "Two" },
      ],
    });

    await finishedSets({ count: 1, goalId: goal.id });

    const boss = items.find((item) => item.kind === "boss" && item.phase === 0);
    const { set } = await readNext(goal.id);

    expect(set.stops.map((stop) => stop.key)).toStrictEqual([`lesson:${lessons[0]?.id}`, "boss:0"]);

    await skipStop({
      goalId: goal.id,
      setId: await readSetId(goal.id),
      stopKey: `lesson:${lessons[0]?.id}`,
      timeZone: SET_ZONE,
    });

    const started = await startStop({
      goalId: goal.id,
      setId: await readSetId(goal.id),
      stopKey: "boss:0",
      timeZone: SET_ZONE,
    });

    expect(started).toMatchObject({ status: "writingNeeded", writing: { kind: "questions" } });

    await expect(
      prisma.studySessionBlock.count({ where: { session: { goalId: goal.id } } }),
    ).resolves.toBe(0);

    await expect(
      skipStop({
        goalId: goal.id,
        setId: await readSetId(goal.id),
        stopKey: "boss:0",
        timeZone: SET_ZONE,
      }),
    ).resolves.toMatchObject({ status: "skipped" });

    await expect(
      prisma.planItem.findUniqueOrThrow({ where: { id: boss?.id } }),
    ).resolves.toMatchObject({ status: "todo" });

    await expect(findOpenSet(goal.id)).resolves.toMatchObject({ number: 3 });
  });
});

async function examGoalFixture({
  lessons = 9,
  plus,
  sets = 5,
  written = false,
}: {
  lessons?: number;
  plus: boolean;
  sets?: number;
  written?: boolean;
}) {
  const blueprint = await examBlueprintFixture({
    structure: {
      formats: [],
      mock: {
        adaptive: false,
        citations: [],
        order: null,
        scoring: { description: "How it's scored", method: "raw" },
        sections: written
          ? (CGU.mock?.sections ?? [])
              .toReversed()
              .map((section) => ({ ...section, day: section.kind === "written" ? 1 : 2 }))
          : [{ day: null, kind: "objective", minutes: 30, name: "Math", questions: 18 }],
        timeLimitMinutes: 30,
        totalQuestions: 18,
      },
      rules: [],
      subjects: [],
    },
  });

  const fixture = await setGoalFixture({
    chapters: [{ lessons, title: "Algebra" }],
    goal: { examBlueprintId: blueprint.id, kind: "exam" },
  });

  await prisma.item.updateMany({
    data: { examBlueprintId: blueprint.id, mockOnly: plus },
    where: { skillId: { in: fixture.skills.map((skill) => skill.id) } },
  });

  if (plus) {
    await prisma.subscription.create({
      data: { plan: "plus", provider: "zoonk", referenceId: fixture.user.id, status: "active" },
    });
  }

  await finishedSets({ count: sets, goalId: fixture.goal.id });

  return fixture;
}

describe("a long task between two sets", () => {
  it("opens the written day with its own name and clock without asking for a paper or starting one", async () => {
    setClock();
    const { goal } = await examGoalFixture({ plus: true, written: true });
    const read = await readNext(goal.id);

    expect(read.set.stops).toMatchObject([
      {
        minutes: 210,
        paper: { canDefer: true, day: 1 },
        questions: null,
        summary: "Short question · Long question",
        title: "Written test",
      },
    ]);

    await expect(readNext(goal.id)).resolves.toStrictEqual(read);
    await expect(prisma.mockExam.count({ where: { goalId: goal.id } })).resolves.toBe(0);

    await expect(
      prisma.followUp.count({ where: { kind: "prepareMockSupply", userId: goal.userId } }),
    ).resolves.toBe(0);

    await expect(prisma.writingAdmission.count({ where: { userId: goal.userId } })).resolves.toBe(
      0,
    );
  });

  it("moves an open written paper past one set, even after a retry and a start from the old screen", async () => {
    setClock();
    const { goal } = await examGoalFixture({ plus: true, written: true });
    const goalId = goal.id;
    await ensureOpenSetFor({ goalId, userId: goal.userId });
    const current = await readNext(goalId);
    const fields = { goalId, setId: current.set.id, timeZone: SET_ZONE };

    expect(current.set.stops).toMatchObject([{ paper: { canDefer: true, day: 1 } }]);
    await expect(deferMock(fields)).resolves.toMatchObject({ next: current });
    await expect(deferMock({ ...fields, day: 2 })).resolves.toMatchObject({ next: current });

    const request = { ...fields, day: 1 };
    const moved = await deferMock(request);

    expect(moved).toMatchObject({ next: { set: { kind: "lessons" } }, status: "ready" });
    await expect(deferMock(request)).resolves.toStrictEqual(moved);

    await expect(
      startStop({ goalId, setId: request.setId, stopKey: "mock", timeZone: SET_ZONE }),
    ).resolves.toMatchObject({ status: "changed" });

    await prisma.mockExam.create({
      data: {
        conditions: {},
        finishedAt: SET_NOW,
        goalId,
        sectionStartedAt: SET_NOW,
        status: "finished",
        userId: goal.userId,
      },
    });

    const { set } = await readNext(goalId);

    for (const stop of set.stops) {
      // oxlint-disable-next-line no-await-in-loop -- Finish each stop in the order the learner sees it.
      await skipStop({ goalId, setId: set.id, stopKey: stop.key, timeZone: SET_ZONE });
    }

    const next = await readNext(goalId);

    expect(next.set.id).not.toBe(request.setId);

    expect(next.set.stops).toMatchObject([
      { kind: "mock", minutes: 210, paper: { day: 1 }, title: "Written test" },
    ]);

    await expect(prisma.mockExam.count({ where: { goalId, status: "active" } })).resolves.toBe(0);
  });

  it.each([{}, { day: null }])(
    "moves a single-day paper with the native request %j",
    async (fields) => {
      setClock();
      const { goal } = await examGoalFixture({ plus: true });

      const body = deferMockBodySchema.parse({
        ...fields,
        setId: await readSetId(goal.id),
        timeZone: SET_ZONE,
      });

      await expect(deferMock({ ...body, goalId: goal.id })).resolves.toMatchObject({
        next: { set: { kind: "lessons" } },
        status: "ready",
      });
    },
  );

  it("keeps the last paper in place when moving it would promise a sitting during rest", async () => {
    setClock();
    const { goal } = await examGoalFixture({ plus: true });

    const timeZone = "Pacific/Kiritimati";

    await prisma.goal.update({
      data: { targetDate: new Date("2026-10-05T00:00:00Z") },
      where: { id: goal.id },
    });

    const home = await readNext(goal.id);

    expect(home.set.stops).toMatchObject([{ paper: { canDefer: true } }]);

    const shown = await getGoalNext({ goalId: goal.id, timeZone });
    const current = expectSet(shown.status === "ready" ? shown.next : undefined);

    expect(current.set.stops).toMatchObject([{ kind: "mock", paper: { canDefer: false } }]);

    await expect(
      deferMock({ day: null, goalId: goal.id, setId: current.set.id, timeZone }),
    ).resolves.toMatchObject({ next: current });
  });

  it("serializes a move with Start and never moves a started clock", async () => {
    setClock();
    const { goal } = await examGoalFixture({ plus: true });
    const goalId = goal.id;
    const request = { goalId, setId: await readSetId(goalId), timeZone: SET_ZONE };

    const [started] = await Promise.all([
      startStop({ ...request, stopKey: "mock" }),
      deferMock({ ...request, day: null }),
    ]);

    const next = await readNext(goalId);
    const count = await prisma.mockExam.count({ where: { goalId } });
    const [stop] = next.set.stops;

    expect([
      { count: 1, set: "mock", start: "started", status: "active" },
      { count: 0, set: "lessons", start: "changed", status: "todo" },
    ]).toContainEqual({ count, set: next.set.kind, start: started.status, status: stop?.status });

    await expect(deferMock({ ...request, day: null })).resolves.toMatchObject({ next });
  });

  it("offers the mock as a stop of its own that a skip passes without blocking the next set", async () => {
    setClock();
    const { goal, lessons } = await examGoalFixture({ plus: true });
    const next = await readNext(goal.id);

    expect(next).toMatchObject({
      following: { lessons: 3, title: "Algebra" },
      nextKey: "mock",
      set: { kind: "mock", title: null },
    });

    expect(next.set.stops).toMatchObject([
      {
        canSkip: true,
        fullPaper: true,
        key: "mock",
        kind: "mock",
        minutes: 30,
        number: 1,
        questions: 18,
      },
    ]);

    await expect(
      skipStop({
        goalId: goal.id,
        setId: await readSetId(goal.id),
        stopKey: "mock",
        timeZone: SET_ZONE,
      }),
    ).resolves.toMatchObject({
      next: { nextKey: `lesson:${lessons[0]?.id}`, set: { kind: "lessons" } },
      status: "skipped",
    });

    await expect(findOpenSet(goal.id)).resolves.toMatchObject({ kind: "lessons", number: 6 });
    await expect(prisma.mockExam.count({ where: { goalId: goal.id } })).resolves.toBe(0);
  });

  it("starts the mock as the exam's whole paper with its real clock", async () => {
    setClock();
    const { goal } = await examGoalFixture({ plus: true });
    const { opening, stop } = await startedStop({ goalId: goal.id, stopKey: "mock" });

    const mock = await prisma.mockExam.findFirstOrThrow({ where: { goalId: goal.id } });

    expect(opening).toMatchObject({ blockId: mock.blockId, kind: "mock" });
    expect(stop).toMatchObject({ fullPaper: true, kind: "mock", status: "active" });

    const resumed = await startedStop({ goalId: goal.id, stopKey: "mock" });

    expect(resumed.opening).toMatchObject({ blockId: mock.blockId });

    await expect(prisma.mockExam.findMany({ where: { goalId: goal.id } })).resolves.toMatchObject([
      { id: mock.id, startedAt: mock.startedAt },
    ]);

    expect(mock.conditions).toMatchObject({
      fullLength: true,
      sections: [{ minutes: 30, name: "Math", questions: 18 }],
    });
  });

  it("starts a mock the learner dated beside their set, and leaves the set as it was once it's done", async () => {
    setClock();
    const { goal } = await examGoalFixture({ plus: true, sets: 1 });
    const before = await readNext(goal.id);

    await expect(
      changeGoalPath({
        goalId: goal.id,
        input: {
          operations: [{ kind: "addMockTurns", turns: [{ day: null, from: "2026-09-30" }] }],
          timeZone: SET_ZONE,
        },
      }),
    ).resolves.toMatchObject({ status: "applied" });

    const dated = await readNext(goal.id);
    const turn = dated.datedMock;

    if (!turn) {
      throw new Error("Expected the dated mock beside the set");
    }

    expect(dated).toMatchObject({ nextKey: turn.key, set: { id: before.set.id } });
    expect(turn).toMatchObject({ fullPaper: true, kind: "mock", status: "todo" });

    const { opening, stop } = await startedStop({
      goalId: goal.id,
      setId: turn.turnId,
      stopKey: turn.key,
    });

    const mock = await prisma.mockExam.findFirstOrThrow({ where: { goalId: goal.id } });

    expect(opening).toMatchObject({ blockId: mock.blockId, kind: "mock" });
    expect(stop).toMatchObject({ key: turn.key, status: "active" });
    expect(mock.conditions).toMatchObject({ fullLength: true, purpose: "planned" });

    await expect(
      finishAndSettle({ blockId: mock.blockId ?? "", input: { timeZone: SET_ZONE } }),
    ).resolves.toMatchObject({ status: "finished" });

    const after = await readNext(goal.id);

    expect(after.datedMock).toBeNull();
    expect(after.set).toMatchObject({ id: before.set.id, kind: "lessons" });
  });

  it("moves on to the next lessons once the mock is finished, and has the path follow its result", async () => {
    setClock();
    const { goal, lessons } = await examGoalFixture({ plus: true });
    const { opening } = await startedStop({ goalId: goal.id, stopKey: "mock" });
    const blockId = opening.kind === "mock" ? opening.blockId : "";

    await expect(
      finishAndSettle({ blockId, input: { timeZone: SET_ZONE } }),
    ).resolves.toMatchObject({ status: "finished" });

    const owed = await prisma.followUp.findFirstOrThrow({
      where: { kind: "catchUpMockReplan", userId: goal.userId },
    });

    await catchUpMockReplan({ goalId: goal.id, timeZone: SET_ZONE, userId: owed.userId });

    const [mock, plan, sets] = await Promise.all([
      prisma.mockExam.findFirstOrThrow({ where: { goalId: goal.id } }),
      prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
      prisma.goalSet.findMany({
        include: { stops: true },
        orderBy: { openedAt: "asc" },
        where: { goalId: goal.id, kind: "mock" },
      }),
    ]);

    expect(mock.status).toBe("finished");
    expect(sets).toMatchObject([{ finishedAt: expect.any(Date), stops: [{ status: "done" }] }]);
    expect(plan.settings).toMatchObject({ mockReplan: { mockId: mock.id } });

    await expect(readNext(goal.id)).resolves.toMatchObject({
      nextKey: `lesson:${pick(lessons, 0).id}`,
      set: { kind: "lessons" },
    });

    await expect(
      prisma.studySessionBlock.findUniqueOrThrow({ where: { id: blockId } }),
    ).resolves.toMatchObject({ finishedOn: SET_TODAY, status: "completed" });
  });

  it("gives a learner without mock exams the all-topic test at the same stop", async () => {
    setClock();
    const { goal, skills } = await examGoalFixture({ plus: false });
    const next = await readNext(goal.id);

    expect(next.set).toMatchObject({ kind: "test" });

    expect(next.set.stops).toMatchObject([
      { canSkip: true, fullPaper: false, key: "test", kind: "test", number: 1 },
    ]);

    const { opening, stop } = await startedStop({ goalId: goal.id, stopKey: "test" });

    const block = await prisma.studySessionBlock.findUniqueOrThrow({
      where: { id: opening.kind === "session" ? (opening.blockId ?? "") : "" },
    });

    const payload = readBlockPayload(block);

    expect(block).toMatchObject({ kind: "practice", status: "active" });
    expect(payload.fullReview).toBe(true);
    expect(payload.skillIds.toSorted()).toStrictEqual(skills.map((skill) => skill.id).toSorted());
    expect(payload.itemIds.length).toBeGreaterThan(10);
    expect(stop.questions).toBe(payload.itemIds.length);
    expect(next.set.stops[0]?.questions).toBe(payload.itemIds.length);
  });

  it("asks the all-topic test about every topic before a second question on any, however many topics", async () => {
    setClock();
    const { goal, skills } = await examGoalFixture({ lessons: 31, plus: false });
    const next = await readNext(goal.id);
    const { opening, stop } = await startedStop({ goalId: goal.id, stopKey: "test" });

    const block = await prisma.studySessionBlock.findUniqueOrThrow({
      where: { id: opening.kind === "session" ? (opening.blockId ?? "") : "" },
    });

    const payload = readBlockPayload(block);
    const items = await prisma.item.findMany({ where: { id: { in: payload.itemIds } } });
    const skillOf = new Map(items.map((item) => [item.id, item.skillId]));
    const firstRound = payload.itemIds.slice(0, skills.length).map((id) => skillOf.get(id));

    expect(new Set(firstRound).size).toBe(skills.length);
    expect(payload.fullReview).toBe(true);
    expect(payload.skillIds.toSorted()).toStrictEqual(skills.map((skill) => skill.id).toSorted());
    expect(stop.questions).toBe(payload.itemIds.length);
    expect(next.set.stops[0]).toMatchObject({ minutes: stop.minutes, questions: stop.questions });
  });
});

describe(requestSetQuestionsFor, () => {
  it("asks for the questions the open set's fight is short of before the learner reaches it", async () => {
    setClock();

    const { goal, items, lessons } = await setGoalFixture({
      chapters: [
        { lessons: 1, title: "One" },
        { lessons: 1, phase: 1, title: "Two" },
      ],
    });

    const ask = () => requestSetQuestionsFor({ goalId: goal.id, userId: goal.userId });
    const boss = items.find((item) => item.kind === "boss" && item.phase === 0);

    await finishedSets({ count: 1, goalId: goal.id });

    await expect(ask()).resolves.toStrictEqual({ status: "ready" });

    await skipStop({
      goalId: goal.id,
      setId: await readSetId(goal.id),
      stopKey: `lesson:${pick(lessons, 0).id}`,
      timeZone: SET_ZONE,
    });

    const first = await ask();

    expect(first).toMatchObject({
      challenges: [{ later: false, planItemId: boss?.id, writes: [{ target: 10 }] }],
      status: "start",
    });

    await expect(ask()).resolves.toStrictEqual(first);

    await expect(
      prisma.usageRecord.count({ where: { targetId: boss?.id, userId: goal.userId } }),
    ).resolves.toBe(1);
  });
});

describe("a language goal's phase call", () => {
  it("opens on its own screen for a learner whose plan has calls, and asks for Plus once it lapses", async () => {
    setClock();

    const { goal, lessons, user } = await setGoalFixture({
      chapters: [
        { lessons: 1, title: "At the café" },
        { lessons: 1, phase: 1, title: "At the station" },
      ],
      goal: { kind: "language", targetLanguage: "es" },
    });

    await finishedSets({ count: 1, goalId: goal.id });

    const free = await readNext(goal.id);

    expect(free.set.stops.map((stop) => stop.kind)).toStrictEqual(["lesson", "practice"]);

    const subscription = await prisma.subscription.create({
      data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
    });

    const plus = await readNext(goal.id);

    expect(plus.set.stops.map((stop) => stop.kind)).toStrictEqual(["lesson", "call"]);

    await skipStop({
      goalId: goal.id,
      setId: await readSetId(goal.id),
      stopKey: `lesson:${pick(lessons, 0).id}`,
      timeZone: SET_ZONE,
    });

    const setId = await readSetId(goal.id);

    const start = () =>
      startStop({ goalId: goal.id, setId, stopKey: "boss:0", timeZone: SET_ZONE });

    const first = await start();

    const block = await prisma.studySessionBlock.findFirstOrThrow({
      where: { session: { goalId: goal.id } },
    });

    expect(first).toMatchObject({
      opening: { blockId: block.id, kind: "checkpoint" },
      status: "started",
      stop: { blockId: block.id, kind: "call", status: "todo" },
    });

    expect(block).toMatchObject({ startedAt: null, status: "active" });

    await expect(start()).resolves.toMatchObject({
      opening: { blockId: block.id },
      status: "started",
    });

    await expect(
      prisma.studySessionBlock.count({ where: { session: { goalId: goal.id } } }),
    ).resolves.toBe(1);

    await expect(
      prisma.studySessionBlock.findUniqueOrThrow({ where: { id: block.id } }),
    ).resolves.toMatchObject({ startedAt: null });

    await prisma.subscription.delete({ where: { id: subscription.id } });

    await expect(start()).resolves.toStrictEqual({ status: "plusRequired" });
  });

  it("finishes the goal when its last call is passed, never asking for the call again", async () => {
    setClock();

    const { goal, plan, user } = await setGoalFixture({
      chapters: [{ lessons: 1, title: "At the café" }],
      goal: { kind: "language", targetLanguage: "es" },
    });

    await Promise.all([
      prisma.subscription.create({
        data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
      }),
      prisma.planItem.updateMany({
        data: { status: "done" },
        where: { kind: "lesson", planId: plan.id },
      }),
      prisma.userProgress.create({ data: { userId: user.id } }),
    ]);

    const { opening } = await startedStop({ goalId: goal.id, stopKey: "boss:0" });

    const row = await prisma.languageConversation.create({
      data: {
        goalId: goal.id,
        kind: "checkpoint",
        language: "en",
        level: "A2",
        minutes: 1,
        reviewRunId: "wrun_last_call",
        scenario: {},
        studyBlockId: opening.kind === "checkpoint" ? opening.blockId : null,
        targetLanguage: "es",
        titleSnapshot: "At the café",
        userId: user.id,
      },
      include: { chapter: { select: { id: true, title: true } } },
    });

    await settleConversation({
      checkpointKind: "boss",
      feedback: null,
      objectives: 1,
      objectivesMet: ["Ordered a coffee"],
      reviewRunId: "wrun_last_call",
      row,
      speakingEvidence: null,
      spokenSeconds: 60,
      timeZone: SET_ZONE,
      usedHelp: false,
      userId: user.id,
    });

    await expect(getGoalNext({ goalId: goal.id })).resolves.toMatchObject({
      next: { status: "finished" },
    });

    await expect(findOpenSet(goal.id)).resolves.toBeNull();
  });

  it("leaves a finished path's call to skip once Plus lapses, so the goal can finish", async () => {
    setClock();

    const { goal, plan, user } = await setGoalFixture({
      chapters: [{ lessons: 1, title: "At the café" }],
      goal: { kind: "language", targetLanguage: "es" },
    });

    const [subscription] = await Promise.all([
      prisma.subscription.create({
        data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
      }),
      prisma.planItem.updateMany({
        data: { status: "done" },
        where: { kind: "lesson", planId: plan.id },
      }),
    ]);

    const call = { goalId: goal.id, stopKey: "boss:0", timeZone: SET_ZONE };
    const { opening } = await startedStop(call);
    const blockId = opening.kind === "checkpoint" ? opening.blockId : "";

    await Promise.all([
      prisma.subscription.delete({ where: { id: subscription.id } }),
      prisma.studySessionBlock.update({ data: { startedAt: SET_NOW }, where: { id: blockId } }),
    ]);

    await expect(startStop({ ...call, setId: await readSetId(goal.id) })).resolves.toMatchObject({
      opening: { blockId },
      status: "started",
    });

    await expect(readNext(goal.id)).resolves.toMatchObject({
      set: { stops: [{ canSkip: true, kind: "call" }] },
    });

    await expect(skipStop({ ...call, setId: await readSetId(goal.id) })).resolves.toMatchObject({
      next: { status: "finished" },
      status: "skipped",
    });
  });
});

describe("a language unit's call", () => {
  it("closes the set that holds the unit's last lessons, as its plan item", async () => {
    setClock();

    const { chapters, goal, lessons, plan, user } = await setGoalFixture({
      chapters: [
        { lessons: 2, title: "At the café" },
        { lessons: 2, title: "At the station" },
      ],
      goal: { kind: "language", targetLanguage: "es" },
    });

    const unit = pick(chapters, 0).chapter;

    const [call] = await Promise.all([
      planItemFixture({
        chapterId: unit.id,
        facts: { unitCall: { minutes: 5 } },
        kind: "checkpoint",
        planId: plan.id,
        position: 100,
        titleSnapshot: "",
      }),
      prisma.subscription.create({
        data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
      }),
      finishedSets({ count: 1, goalId: goal.id }),
    ]);

    const { set } = await readNext(goal.id);

    expect(set.stops.map((stop) => [stop.kind, stop.key])).toStrictEqual([
      ["lesson", `lesson:${pick(lessons, 0).id}`],
      ["lesson", `lesson:${pick(lessons, 1).id}`],
      ["call", `call:${unit.id}`],
    ]);

    for (const lesson of lessons.slice(0, 2)) {
      // oxlint-disable-next-line no-await-in-loop -- One skip at a time, as a learner taps them.
      const setId = await readSetId(goal.id);
      // oxlint-disable-next-line no-await-in-loop -- One skip at a time, as a learner taps them.
      await skipStop({
        goalId: goal.id,
        setId,
        stopKey: `lesson:${lesson.id}`,
        timeZone: SET_ZONE,
      });
    }

    const started = await startStop({
      goalId: goal.id,
      setId: await readSetId(goal.id),
      stopKey: `call:${unit.id}`,
      timeZone: SET_ZONE,
    });

    const block = await prisma.studySessionBlock.findFirstOrThrow({
      where: { session: { goalId: goal.id } },
    });

    expect(started).toMatchObject({
      opening: { blockId: block.id, kind: "checkpoint" },
      status: "started",
      stop: { kind: "call", planItemId: call.id },
    });

    expect(readBlockPayload(block)).toMatchObject({
      checkpoint: { call: true, kind: "weekly", unitCall: { chapterId: unit.id } },
      planItemId: call.id,
    });
  });
});

describe("a set the learner skipped whole", () => {
  it("brings no mock closer and has no practice to ask", async () => {
    setClock();
    const { goal, lessons } = await examGoalFixture({ plus: true, sets: 4 });
    const keys = lessons.slice(0, 3).map((lesson) => `lesson:${lesson.id}`);

    for (const stopKey of [...keys, "practice"]) {
      // oxlint-disable-next-line no-await-in-loop -- One skip at a time, as a learner taps them.
      const setId = await readSetId(goal.id);
      // oxlint-disable-next-line no-await-in-loop -- One skip at a time, as a learner taps them.
      await skipStop({ goalId: goal.id, setId, stopKey, timeZone: SET_ZONE });
    }

    const next = await readNext(goal.id);

    expect(next.set).toMatchObject({ kind: "lessons" });
    expect(next.set.stops.map((stop) => stop.key)).toStrictEqual([...keys, "practice"]);

    await expect(
      prisma.goalSet.count({ where: { goalId: goal.id, kind: "lessons" } }),
    ).resolves.toBe(6);

    const setId = await readSetId(goal.id);

    for (const stopKey of keys) {
      // oxlint-disable-next-line no-await-in-loop -- One skip at a time, as a learner taps them.
      await skipStop({ goalId: goal.id, setId, stopKey, timeZone: SET_ZONE });
    }

    await expect(
      startStop({
        goalId: goal.id,
        setId: await readSetId(goal.id),
        stopKey: "practice",
        timeZone: SET_ZONE,
      }),
    ).resolves.toMatchObject({ status: "changed" });

    await expect(
      prisma.studySessionBlock.count({ where: { session: { goalId: goal.id } } }),
    ).resolves.toBe(0);
  });
});
