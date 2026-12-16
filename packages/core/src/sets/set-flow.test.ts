import { prisma } from "@zoonk/db";
import { brazilRegionsMapFixture } from "@zoonk/testing/fixtures/map-visuals";
import { choiceItemContent, itemFixture, itemSetFixture } from "@zoonk/testing/fixtures/skills";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { changeGoalPath } from "../plans/change-goal-plan";
import { getBlockItemIds, readBlockPayload } from "../sessions/block-payload";
import { finishStudyBlock } from "../sessions/finish-study-block";
import { getStudyBlock } from "../sessions/get-study-block";
import { getStudyBlockStory } from "../sessions/get-study-block-story";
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
import { getGoalNext } from "./get-goal-next";
import { skipStop } from "./skip-stop";
import { startStop } from "./start-stop";

function setClock() {
  freezeClock();
  vi.setSystemTime(SET_NOW);
}

type Fixture = Awaited<ReturnType<typeof setGoalFixture>>;

/** Plays the goal's first set of lessons, leaving its second set open. */
async function playFirstSet({ chapters, goal, lessons }: Fixture) {
  const rows = chapters[0]?.rows ?? [];

  for (const [index, lesson] of lessons.slice(0, 3).entries()) {
    // oxlint-disable-next-line no-await-in-loop -- One lesson at a time, as a learner plays them.
    await startedStop({ goalId: goal.id, stopKey: `lesson:${lesson.id}` });
    // oxlint-disable-next-line no-await-in-loop -- One lesson at a time, as a learner plays them.
    await playLesson({ lessonId: lesson.id, steps: rows[index]?.steps ?? [] });
  }
}

async function skip({ goalId, stopKey }: { goalId: string; stopKey: string }) {
  return skipStop({ goalId, setId: await readSetId(goalId), stopKey, timeZone: SET_ZONE });
}

describe(changeGoalPath, () => {
  it.each([
    { firstArea: "Law", kind: "focusAreas", secondArea: "History" },
    { firstArea: "History", kind: "skipAreas", secondArea: "Law" },
  ] as const)(
    "changes the waiting exam set on $kind, but keeps the set once a lesson starts",
    async ({ kind, firstArea, secondArea }) => {
      setClock();

      const fixture = await setGoalFixture({
        chapters: [
          { area: "History", lessons: 9, title: "History" },
          { area: "Law", lessons: 6, title: "Law" },
          { area: "Strategy", lessons: 6, title: "Strategy" },
        ],
        goal: { kind: "exam" },
      });

      const goalId = fixture.goal.id;

      const edit = (area: string) =>
        changeGoalPath({ goalId, input: { operations: [{ areas: [area], kind }] } });

      await playFirstSet(fixture);
      const waiting = await findOpenSet(goalId);

      expect(waiting?.stops[0]?.lessonId).toBe(pick(fixture.lessons, 3).id);

      await expect(edit(firstArea)).resolves.toMatchObject({ status: "applied" });

      const next = await getGoalNext({ goalId, timeZone: SET_ZONE });
      const set = expectSet(next.status === "ready" ? next.next : undefined).set;
      const first = pick(set.stops, 0);

      expect(first.lessonId).toBe(pick(fixture.lessons, 9).id);

      const { stop } = await startedStop({ goalId, stopKey: first.key });

      await expect(edit(secondArea)).resolves.toMatchObject({ status: "applied" });

      const active = await findOpenSet(goalId);

      expect(active?.stops[0]).toMatchObject({ blockId: stop.blockId, key: first.key });
    },
  );
});

describe("a set's closing practice", () => {
  it("asks about what the set taught, finishes the set and tells the finished-set screen what was earned", async () => {
    setClock();
    const fixture = await setGoalFixture();
    const { goal, lessons, skills } = fixture;

    await playFirstSet(fixture);

    const second = await findOpenSet(goal.id);

    await skip({ goalId: goal.id, stopKey: `lesson:${lessons[3]?.id}` });

    for (const [offset, lesson] of lessons.slice(4, 6).entries()) {
      // oxlint-disable-next-line no-await-in-loop -- One lesson at a time, as a learner plays them.
      await startedStop({ goalId: goal.id, stopKey: `lesson:${lesson.id}` });

      // oxlint-disable-next-line no-await-in-loop -- One lesson at a time, as a learner plays them.
      await playLesson({
        lessonId: lesson.id,
        steps: fixture.chapters[0]?.rows[4 + offset]?.steps ?? [],
      });
    }

    const visual = brazilRegionsMapFixture();

    const map = await itemSetFixture({
      content: { source: null, text: null, title: visual.title, visual },
      kind: "chart",
    });

    const [, kept] = await Promise.all(
      [3, 4, 6].map((index, setPosition) =>
        itemFixture({ setId: map.id, setPosition, skillId: pick(skills, index).id }),
      ),
    );

    const { opening, stop } = await startedStop({ goalId: goal.id, stopKey: "practice" });

    if (opening.kind !== "session" || !opening.blockId) {
      throw new Error("Expected the practice to open on the session screen");
    }

    const block = await prisma.studySessionBlock.findUniqueOrThrow({
      where: { id: opening.blockId },
    });

    const taught = new Set(skills.slice(4, 6).map((skill) => skill.id));

    const asked = await prisma.item.findMany({
      where: { id: { in: getBlockItemIds(readBlockPayload(block)) } },
    });

    expect(block).toMatchObject({ kind: "practice", status: "active" });
    expect(stop).toMatchObject({ kind: "practice", questions: 6, status: "active" });
    expect(asked).toHaveLength(6);

    const detail = await getStudyBlock({ blockId: block.id, sessionId: block.sessionId });

    expect(
      detail.status === "ready" && detail.detail.questions.filter((question) => question.set),
    ).toMatchObject([{ itemId: kept?.id, set: { count: 1, id: map.id, position: 0, visual } }]);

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

  it("asks the lessons' own questions moments after they were answered when there are no others", async () => {
    setClock();
    const fixture = await setGoalFixture({ ownQuestionsOnly: true });
    const { goal, lessons, skills } = fixture;

    await playFirstSet(fixture);

    for (const [offset, lesson] of lessons.slice(3, 6).entries()) {
      // oxlint-disable-next-line no-await-in-loop -- One lesson at a time, as a learner plays them.
      await startedStop({ goalId: goal.id, stopKey: `lesson:${lesson.id}` });

      // oxlint-disable-next-line no-await-in-loop -- One lesson at a time, as a learner plays them.
      await playLesson({
        lessonId: lesson.id,
        steps: fixture.chapters[0]?.rows[3 + offset]?.steps ?? [],
      });
    }

    const { opening } = await startedStop({ goalId: goal.id, stopKey: "practice" });

    const block = await prisma.studySessionBlock.findUniqueOrThrow({
      where: { id: opening.kind === "session" ? (opening.blockId ?? "") : "" },
    });

    const asked = await prisma.item.findMany({
      where: { id: { in: getBlockItemIds(readBlockPayload(block)) } },
    });

    expect(asked.map((item) => item.skillId).toSorted()).toStrictEqual(
      skills
        .slice(3, 6)
        .map((skill) => skill.id)
        .toSorted(),
    );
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
      // oxlint-disable-next-line no-await-in-loop -- One skip at a time, as a learner taps them.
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
    const { next, opening } = await startedStop({ goalId: goal.id, stopKey });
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

describe("a closing stop with too few questions to ask", () => {
  it("has a practice's questions written, and stays due until there are some", async () => {
    setClock();
    const { goal, skills } = await setGoalFixture({ ownQuestionsOnly: true });
    const taught = skills.slice(0, 3).map((skill) => skill.id);

    await finishedSets({ count: 1, goalId: goal.id });
    await prisma.item.deleteMany({ where: { skillId: { in: taught } } });

    const setId = await readSetId(goal.id);

    const start = (afterWriting?: boolean) =>
      startStop({ afterWriting, goalId: goal.id, setId, stopKey: "practice", timeZone: SET_ZONE });

    await expect(start()).resolves.toMatchObject({
      status: "writingNeeded",
      writing: {
        kind: "questions",
        request: { writes: [{ questionsPerSkill: 2, skillIds: expect.arrayContaining(taught) }] },
      },
    });

    await expect(start(true)).resolves.toStrictEqual({ status: "questionsNeeded" });
    await expect(readSetId(goal.id)).resolves.toBe(setId);

    await itemFixture({ content: choiceItemContent(), skillId: pick(taught, 0) });

    await expect(start(true)).resolves.toMatchObject({
      status: "started",
      stop: { key: "practice", questions: 1 },
    });
  });

  it.each([
    { finished: 1, left: 0, stopKey: "practice" },
    { finished: 2, left: 3, stopKey: "trickster" },
  ])(
    "keeps the $stopKey of a goal nothing writes questions for, until the learner skips it",
    async ({ finished, left, stopKey }) => {
      setClock();

      const { goal, skills } = await setGoalFixture({
        goal: { kind: "language", targetLanguage: "es" },
        ownQuestionsOnly: true,
      });

      await finishedSets({ count: finished, goalId: goal.id });

      await prisma.item.deleteMany({
        where: { skillId: { in: skills.slice(left, 3).map((skill) => skill.id) } },
      });

      const setId = await readSetId(goal.id);

      await expect(
        startStop({ goalId: goal.id, setId, stopKey, timeZone: SET_ZONE }),
      ).resolves.toStrictEqual({ status: "questionsNeeded" });

      const read = await getGoalNext({ goalId: goal.id, timeZone: SET_ZONE });
      const { set } = expectSet(read.status === "ready" ? read.next : undefined);

      expect(set.id).toBe(setId);
      expect(set.stops.at(-1)).toMatchObject({ canSkip: true, key: stopKey, status: "todo" });

      await expect(skip({ goalId: goal.id, stopKey })).resolves.toMatchObject({
        status: "skipped",
      });
    },
  );
});
