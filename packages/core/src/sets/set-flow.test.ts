import { prisma } from "@zoonk/db";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { getBlockItemIds, readBlockPayload } from "../sessions/block-payload";
import { finishStudyBlock } from "../sessions/finish-study-block";
import { getStudyBlockStory } from "../sessions/get-study-block-story";
import { expectSet, playBlock, playLesson, startedStop } from "./_test-utils/play-stop";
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

function setClock() {
  freezeClock();
  vi.setSystemTime(SET_NOW);
}

type Fixture = Awaited<ReturnType<typeof setGoalFixture>>;

/** Plays the goal's first set of lessons, leaving its second set open. */
async function playFirstSet({ chapters, goal, lessons }: Fixture) {
  const rows = chapters[0]?.rows ?? [];

  for (const [index, lesson] of lessons.slice(0, 3).entries()) {
    // One lesson at a time, as a learner plays them.
    // oxlint-disable-next-line no-await-in-loop
    const set = await findOpenSet(goal.id);

    // oxlint-disable-next-line no-await-in-loop
    await startedStop({ goalId: goal.id, setId: set?.id ?? null, stopKey: `lesson:${lesson.id}` });
    // oxlint-disable-next-line no-await-in-loop
    await playLesson({ lessonId: lesson.id, steps: rows[index]?.steps ?? [] });
  }
}

async function skip({ goalId, stopKey }: { goalId: string; stopKey: string }) {
  const set = await findOpenSet(goalId);
  return skipStop({ goalId, setId: set?.id ?? null, stopKey, timeZone: SET_ZONE });
}

describe("a set's closing practice", () => {
  it("asks about what the set taught, finishes the set and tells the finished-set screen what was earned", async () => {
    setClock();
    const fixture = await setGoalFixture();
    const { goal, lessons, skills } = fixture;

    await playFirstSet(fixture);

    const second = await findOpenSet(goal.id);

    await skip({ goalId: goal.id, stopKey: `lesson:${lessons[3]?.id}` });

    for (const [offset, lesson] of lessons.slice(4, 6).entries()) {
      // One lesson at a time, as a learner plays them.
      // oxlint-disable-next-line no-await-in-loop
      await startedStop({
        goalId: goal.id,
        setId: second?.id ?? null,
        stopKey: `lesson:${lesson.id}`,
      });

      // oxlint-disable-next-line no-await-in-loop
      await playLesson({
        lessonId: lesson.id,
        steps: fixture.chapters[0]?.rows[4 + offset]?.steps ?? [],
      });
    }

    const { opening, stop } = await startedStop({
      goalId: goal.id,
      setId: second?.id ?? null,
      stopKey: "practice",
    });

    if (opening.kind !== "session" || !opening.blockId) {
      throw new Error("Expected the practice to open on the session screen");
    }

    const block = await prisma.studySessionBlock.findUniqueOrThrow({
      where: { id: opening.blockId },
    });

    const taught = new Set(skills.slice(3, 6).map((skill) => skill.id));

    const asked = await prisma.item.findMany({
      where: { id: { in: getBlockItemIds(readBlockPayload(block)) } },
    });

    expect(block).toMatchObject({ kind: "practice", status: "active" });
    expect(stop).toMatchObject({ kind: "practice", questions: 6, status: "active" });
    expect(asked).toHaveLength(6);
    expect(asked.every((item) => taught.has(item.skillId))).toBe(true);

    const { completion } = await playBlock({
      blockId: opening.blockId,
      sessionId: opening.sessionId,
    });

    const setDone = completion.story?.beats.at(-1);

    await expect(
      prisma.studySessionBlock.findUniqueOrThrow({ where: { id: opening.blockId } }),
    ).resolves.toMatchObject({ finishedOn: SET_TODAY, status: "completed" });

    expect(setDone).toMatchObject({
      brainPower: expect.any(Number),
      kind: "setDone",
      lessonsDone: 2,
      nextKind: "lesson",
      setId: second?.id,
      stops: [
        { kind: "lesson", status: "skipped" },
        { kind: "lesson", status: "done" },
        { kind: "lesson", status: "done" },
        { kind: "practice", status: "done" },
      ],
      title: "How shares work",
    });

    const third = await findOpenSet(goal.id);

    expect(third).toMatchObject({ number: 3, title: "How shares work" });

    // The lesson that was skipped comes back first, and the set fills up from the next chapter:
    // those are the phase's last lessons, so its challenge closes the set.
    expect(third?.stops.map((saved) => saved.key)).toStrictEqual([
      `lesson:${lessons[3]?.id}`,
      ...lessons.slice(6, 9).map((lesson) => `lesson:${lesson.id}`),
      "boss:0",
    ]);

    expect(expectSet(completion.goalNext).set.id).toBe(third?.id);

    const replay = await finishStudyBlock({
      blockId: opening.blockId,
      input: { timeZone: SET_ZONE },
      sessionId: opening.sessionId,
    });

    const story = await getStudyBlockStory({
      blockId: opening.blockId,
      sessionId: opening.sessionId,
    });

    expect(replay.status === "ready" && replay.completion.story?.beats.at(-1)).toStrictEqual(
      setDone,
    );

    expect(story.status === "ready" && story.story.beats.at(-1)).toStrictEqual(setDone);
    await expect(prisma.goalSet.count({ where: { goalId: goal.id } })).resolves.toBe(3);
  });
});

describe(skipStop, () => {
  it("leaves nothing behind for a skipped practice, and brings a skipped lesson back in a later set", async () => {
    setClock();
    const fixture = await setGoalFixture();
    const { goal, lessons } = fixture;

    await playFirstSet(fixture);

    const second = await findOpenSet(goal.id);
    const keys = lessons.slice(3, 6).map((lesson) => `lesson:${lesson.id}`);

    for (const stopKey of keys) {
      // One skip at a time, as a learner taps them.
      // oxlint-disable-next-line no-await-in-loop
      await expect(skip({ goalId: goal.id, stopKey })).resolves.toMatchObject({
        status: "skipped",
        story: null,
      });
    }

    // Nothing in the set was done, so skipping its last stop has no finished set to show.
    await expect(skip({ goalId: goal.id, stopKey: "practice" })).resolves.toMatchObject({
      next: { set: { kind: "lessons" } },
      status: "skipped",
      story: null,
    });

    await expect(
      prisma.goalSet.findUniqueOrThrow({ where: { id: second?.id } }),
    ).resolves.toMatchObject({ finishedAt: expect.any(Date) });

    const third = await findOpenSet(goal.id);

    // The set skipped whole brought the Trickster no closer: the third set closes as the second did.
    expect(third?.stops.map((saved) => saved.key)).toStrictEqual([...keys, "practice"]);
    expect(third?.stops.every((saved) => saved.status === "todo")).toBe(true);

    await expect(
      prisma.studySessionBlock.count({
        where: { kind: { not: "learn" }, session: { goalId: goal.id } },
      }),
    ).resolves.toBe(0);

    await expect(
      prisma.planItem.count({ where: { plan: { goalId: goal.id }, status: "todo" } }),
    ).resolves.toBe(7);
  });

  it("passes over a lesson that's under way with its stop, and refuses a stale set", async () => {
    setClock();
    const { goal, lessons } = await setGoalFixture();
    const stopKey = `lesson:${lessons[0]?.id}`;
    const { next, opening } = await startedStop({ goalId: goal.id, setId: null, stopKey });
    const stale = { goalId: goal.id, setId: crypto.randomUUID(), stopKey, timeZone: SET_ZONE };

    await expect(skipStop(stale)).resolves.toMatchObject({ status: "changed" });

    await expect(skipStop({ ...stale, setId: next.set.id })).resolves.toMatchObject({
      next: { nextKey: `lesson:${lessons[1]?.id}` },
      status: "skipped",
    });

    await expect(
      prisma.studySessionBlock.findUniqueOrThrow({
        where: { id: opening.kind === "lesson" ? opening.blockId : "" },
      }),
    ).resolves.toMatchObject({ status: "skipped" });

    await expect(skipStop({ ...stale, setId: next.set.id })).resolves.toMatchObject({
      status: "changed",
    });
  });

  it("answers the same skip sent twice as it did once, never skipping the lesson again in the next set", async () => {
    setClock();

    const { goal, lessons } = await setGoalFixture({
      chapters: [
        { lessons: 1, title: "One" },
        { lessons: 1, phase: 1, title: "Two" },
      ],
    });

    const lessonId = pick(lessons, 0).id;
    const next = await getGoalNext({ goalId: goal.id });
    const read = expectSet(next.status === "ready" ? next.next : undefined);
    const request = { goalId: goal.id, setId: read.set.id, stopKey: `lesson:${lessonId}` };
    const skipOnce = () => skipStop({ ...request, timeZone: SET_ZONE });
    const results = await Promise.all([skipOnce(), skipOnce()]);

    expect(results.map((result) => result.status).toSorted()).toStrictEqual(["changed", "skipped"]);
    await expect(skipOnce()).resolves.toMatchObject({ status: "changed" });

    await expect(
      prisma.goalSet.findUniqueOrThrow({ where: { id: read.set.id ?? "" } }),
    ).resolves.toMatchObject({ finishedAt: expect.any(Date) });

    await expect(
      prisma.goalSetStop.count({ where: { lessonId, status: "skipped" } }),
    ).resolves.toBe(1);
  });

  it("can't skip away the challenges a goal needs won to finish", async () => {
    setClock();
    const { goal, plan } = await setGoalFixture({ chapters: [{ lessons: 1, title: "One" }] });

    await prisma.planItem.updateMany({
      data: { status: "done" },
      where: { kind: "lesson", planId: plan.id },
    });

    await expect(skip({ goalId: goal.id, stopKey: "boss:0" })).resolves.toStrictEqual({
      status: "notSkippable",
    });

    await expect(getGoalNext({ goalId: goal.id })).resolves.toMatchObject({
      next: { nextKey: "boss:0", set: { stops: [{ canSkip: false, status: "todo" }] } },
    });
  });
});

/** Finishes a block that asked one Focus test question and reads what its finish owed the plan. */
async function settleTestBlock({ goal, skills, user }: Fixture) {
  mockSession(user.id);

  const [item, session] = await Promise.all([
    prisma.item.findFirstOrThrow({ where: { skillId: skills[0]?.id } }),
    studySessionFixture({ goalId: goal.id, localDate: SET_TODAY, userId: user.id }),
  ]);

  const block = await studySessionBlockFixture({
    kind: "review",
    payload: { placementItemIds: [item.id] },
    sessionId: session.id,
    startedAt: SET_NOW,
    status: "active",
  });

  await playBlock({ blockId: block.id, sessionId: session.id });

  return prisma.followUp.findMany({
    select: { input: true },
    where: { key: session.id, kind: "settleSessionPlan", userId: user.id },
  });
}

describe("a block that asked an exam goal's Focus test questions", () => {
  it.each([true, false])(
    "owes the Focus test's settlement for a saved path: %s",
    async (savedPath) => {
      setClock();

      const fixture = await setGoalFixture({
        goal: { kind: "exam" },
        inputsKey: savedPath ? "path:test" : null,
      });

      const owed = await settleTestBlock(fixture);

      expect(owed).toStrictEqual([
        { input: { goalId: fixture.goal.id, sessionId: expect.any(String), timeZone: "UTC" } },
      ]);
    },
  );
});
