import { prisma } from "@zoonk/db";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { lessonSkillFixture } from "@zoonk/testing/fixtures/library-lessons";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { getSecondTakeIdentityKey } from "../library/second-takes/second-take-identity";
import { parsePlanSettings } from "../plans/path/plan-state";
import { readBlockPayload } from "../sessions/block-payload";
import { expectSet, playLesson, readSetId, startedStop } from "./_test-utils/play-stop";
import { SET_NOW, SET_ZONE, finishedSets, pick, setGoalFixture } from "./_test-utils/set-goal";
import { getGoalNext } from "./get-goal-next";
import { skipStop } from "./skip-stop";
import { startStop } from "./start-stop";

const REDO_ID = "asked-again";
const REDO_KEY = `redo:${REDO_ID}`;

function daysAgo(days: number) {
  return new Date(SET_NOW.getTime() - days * MS_PER_DAY);
}

async function readNext(goalId: string) {
  const result = await getGoalNext({ goalId });
  return expectSet(result.status === "ready" ? result.next : undefined);
}

function readRedos(goalId: string) {
  return prisma.plan
    .findUniqueOrThrow({ where: { goalId } })
    .then((plan) => parsePlanSettings(plan.settings).lessonRedos);
}

/** A goal whose first set is finished, so the next set to open is its second. */
async function secondSetFixture() {
  freezeClock();
  vi.setSystemTime(SET_NOW);

  const fixture = await setGoalFixture();
  const studied = fixture.lessons.slice(0, 3).map((lesson) => lesson.id);

  await prisma.planItem.updateMany({
    data: { completedAt: daysAgo(12), status: "done" },
    where: { lessonId: { in: studied }, planId: fixture.plan.id },
  });

  await finishedSets({ count: 1, goalId: fixture.goal.id });

  return { ...fixture, rows: fixture.chapters.flatMap((chapter) => chapter.rows) };
}

async function askToRedo({ lessonId, planId }: { lessonId: string; planId: string }) {
  const plan = await prisma.plan.findUniqueOrThrow({ where: { id: planId } });

  await prisma.plan.update({
    data: {
      settings: {
        ...parsePlanSettings(plan.settings),
        lessonRedos: [{ from: "2026-09-30", id: REDO_ID, lessonId, minutes: 4, status: "pending" }],
      },
    },
    where: { id: planId },
  });
}

describe("a lesson the learner asked to redo", () => {
  it("comes back at the front of the next set to open and is done once it's studied again", async () => {
    const { goal, lessons, plan, rows } = await secondSetFixture();
    const again = pick(lessons, 0);
    const fourth = `lesson:${pick(lessons, 3).id}`;

    await askToRedo({ lessonId: again.id, planId: plan.id });

    const opened = await startedStop({ goalId: goal.id, stopKey: fourth });
    const setId = opened.next.set.id;

    expect(opened.next.set.stops.map((stop) => stop.key)).toStrictEqual([
      REDO_KEY,
      fourth,
      `lesson:${pick(lessons, 4).id}`,
      `lesson:${pick(lessons, 5).id}`,
      "practice",
    ]);

    expect(opened.next.set.stops[0]).toMatchObject({
      canSkip: true,
      kind: "lesson",
      lessonId: again.id,
      status: "todo",
      title: again.title,
    });

    const { opening } = await startedStop({ goalId: goal.id, setId, stopKey: REDO_KEY });

    const block = await prisma.studySessionBlock.findFirstOrThrow({
      where: { lessonId: again.id, session: { goalId: goal.id } },
    });

    expect(opening).toMatchObject({ kind: "lesson", lessonId: again.id });

    expect(readBlockPayload(block)).toMatchObject({
      lessonRedoId: REDO_ID,
      planItemId: null,
      returning: "asked",
    });

    await playLesson({ lessonId: again.id, steps: pick(rows, 0).steps });

    const next = await readNext(goal.id);

    expect(next.set.stops[0]).toMatchObject({ key: REDO_KEY, status: "done" });
    await expect(readRedos(goal.id)).resolves.toMatchObject([{ id: REDO_ID, status: "done" }]);
  });

  it("comes back in the set after one where it was skipped, and is passed over once the ask is undone", async () => {
    const { goal, lessons, plan } = await secondSetFixture();

    await askToRedo({ lessonId: pick(lessons, 0).id, planId: plan.id });

    const second = lessons.slice(3, 6).map((lesson) => `lesson:${lesson.id}`);

    for (const stopKey of [REDO_KEY, ...second, "practice"]) {
      // oxlint-disable-next-line no-await-in-loop -- One skip at a time, as a learner taps them.
      const setId = await readSetId(goal.id);
      // oxlint-disable-next-line no-await-in-loop -- One skip at a time, as a learner taps them.
      await skipStop({ goalId: goal.id, setId, stopKey, timeZone: SET_ZONE });
    }

    const third = await readNext(goal.id);

    expect(third.set.stops.map((stop) => stop.key)).toStrictEqual([
      REDO_KEY,
      ...second,
      "practice",
    ]);

    expect(third.nextKey).toBe(REDO_KEY);

    await prisma.plan.update({
      data: { settings: { ...parsePlanSettings(plan.settings), lessonRedos: [] } },
      where: { id: plan.id },
    });

    const start = { goalId: goal.id, setId: third.set.id, stopKey: REDO_KEY, timeZone: SET_ZONE };

    await expect(startStop(start)).resolves.toMatchObject({
      next: { nextKey: pick(second, 0) },
      status: "changed",
    });

    await expect(
      prisma.studySessionBlock.count({ where: { session: { goalId: goal.id } } }),
    ).resolves.toBe(0);
  });
});

describe("a skill the learner keeps missing after going back to its lesson", () => {
  it("gets a lesson that teaches it another way: asked for when a set opens, served once in the next", async () => {
    const { goal, lessons, rows, skills, user } = await secondSetFixture();
    const skill = pick(skills, 0);
    const items = await prisma.item.findMany({ where: { skillId: skill.id } });

    await learningEventFixture({
      contentIds: { lessonId: pick(lessons, 0).id },
      endedAt: daysAgo(12),
      kind: "review",
      userId: user.id,
    });

    await Promise.all(
      items
        .slice(0, 2)
        .map((item, offset) =>
          attemptFixture({
            answeredAt: daysAgo(2 - offset),
            cause: "gap",
            evidence: "independent",
            isCorrect: false,
            itemId: item.id,
            skillId: skill.id,
            userId: user.id,
          }),
        ),
    );

    const second = lessons.slice(3, 6);
    const key = `anotherWay:${skill.id}`;

    const opened = await startedStop({
      goalId: goal.id,
      setId: await readSetId(goal.id),
      stopKey: `lesson:${pick(second, 0).id}`,
    });

    expect(opened.next.set.stops.map((stop) => stop.key)).not.toContain(key);

    await expect(
      prisma.followUp.findMany({ where: { kind: "writeSecondTake", userId: user.id } }),
    ).resolves.toMatchObject([{ input: { skillId: skill.id, userId: user.id } }]);

    const retake = await playableLessonFixture({
      lesson: {
        estimatedMinutes: 4,
        identityKey: getSecondTakeIdentityKey({ ownerId: null, skillId: skill.id }),
        title: "Shares, another way",
      },
      steps: ["explanation", "check"],
    });

    await lessonSkillFixture({ lessonId: retake.lesson.id, skillId: skill.id });

    for (const [index, lesson] of second.entries()) {
      // oxlint-disable-next-line no-await-in-loop -- One lesson at a time, as a learner studies them.
      await startedStop({
        goalId: goal.id,
        setId: opened.next.set.id,
        stopKey: `lesson:${lesson.id}`,
      });

      // oxlint-disable-next-line no-await-in-loop -- One lesson at a time, as a learner studies them.
      await playLesson({ lessonId: lesson.id, steps: pick(rows, index + 3).steps });
    }

    const skipped = await skipStop({
      goalId: goal.id,
      setId: opened.next.set.id,
      stopKey: "practice",
      timeZone: SET_ZONE,
    });

    const third = expectSet(skipped.status === "skipped" ? skipped.next : undefined);

    expect(third.nextKey).toBe(key);

    expect(third.set.stops[0]).toMatchObject({
      key,
      kind: "lesson",
      lessonId: retake.lesson.id,
      title: "Shares, another way",
    });

    await startedStop({ goalId: goal.id, setId: third.set.id, stopKey: key });

    const block = await prisma.studySessionBlock.findFirstOrThrow({
      where: { lessonId: retake.lesson.id, session: { goalId: goal.id } },
    });

    expect(readBlockPayload(block)).toMatchObject({
      returning: "anotherWay",
      skillIds: [skill.id],
    });

    await playLesson({ lessonId: retake.lesson.id, steps: retake.steps });

    await expect(readNext(goal.id)).resolves.toMatchObject({
      nextKey: `lesson:${pick(lessons, 6).id}`,
      set: { stops: [{ key, status: "done" }, {}, {}, {}, {}] },
    });
  });
});
