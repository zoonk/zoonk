import { db, foundRow, matching, tables } from "@zoonk/db";
import { lessonSkillFixture } from "@zoonk/testing/fixtures/library-lessons";
import { brazilRegionsMapFixture } from "@zoonk/testing/fixtures/map-visuals";
import { choiceItemContent, itemFixture, itemSetFixture } from "@zoonk/testing/fixtures/skills";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { changeGoalPath } from "../plans/change-goal-plan";
import { dueSkillFixture } from "../sessions/_test-utils/session-goal";
import { getBlockItemIds, readBlockPayload } from "../sessions/block-payload";
import { finishStudyBlock } from "../sessions/finish-study-block";
import { getStudyBlock } from "../sessions/get-study-block";
import { getStudyBlockStory } from "../sessions/get-study-block-story";
import {
  PATH_NOW,
  PATH_TODAY,
  PATH_ZONE,
  pathGoalFixture,
  pick,
  settleItems,
} from "./_test-utils/path-goal";
import { playBlock, readNext, startedStop } from "./_test-utils/play-stop";
import { startStop } from "./start-stop";

function setClock() {
  freezeClock();
  vi.setSystemTime(PATH_NOW);
}

type Fixture = Awaited<ReturnType<typeof pathGoalFixture>>;

async function studyFirstBlock({ items }: Pick<Fixture, "items">) {
  await settleItems({ ids: items.slice(0, 3).map(({ id }) => id) });
  return pick(items, 3);
}

function practiceKey({ lessons }: Pick<Fixture, "lessons">): string {
  return `practice:lesson:${pick(lessons, 0).id}`;
}

describe(changeGoalPath, () => {
  it.each([
    { firstArea: "Law", kind: "focusAreas", secondArea: "Ethics" },
    { firstArea: "History", kind: "skipAreas", secondArea: "Law" },
  ] as const)(
    "changes what comes next on $kind, but keeps the block once a lesson of it starts",
    async ({ kind, firstArea, secondArea }) => {
      setClock();

      const { goal } = await pathGoalFixture({
        chapters: [
          { area: "History", lessons: 3, title: "History" },
          { area: "Law", lessons: 6, title: "Law" },
          { area: "Strategy", lessons: 6, title: "Strategy" },
          { area: "Ethics", lessons: 6, title: "Ethics" },
        ],
        goal: { kind: "exam" },
      });

      const edit = (area: string) =>
        changeGoalPath({ goalId: goal.id, input: { operations: [{ areas: [area], kind }] } });

      const before = await readNext(goal.id);

      await expect(edit(firstArea)).resolves.toMatchObject({ status: "applied" });

      const waiting = await readNext(goal.id);

      expect(before.block.title).toBe("History");
      expect(waiting.block.title).toBe("Law");

      const { stop } = await startedStop({ goalId: goal.id, stopKey: waiting.nextKey ?? "" });

      await expect(edit(secondArea)).resolves.toMatchObject({ status: "applied" });

      const next = await readNext(goal.id);

      expect(next.nextKey).toBe(waiting.nextKey);

      expect(next.block.stops.find(({ key }) => key === stop.key)).toMatchObject({
        blockId: stop.blockId,
        status: "active",
      });
    },
  );
});

describe("a block's closing practice", () => {
  it("comes right after the block's last lesson and is the same one on a second device", async () => {
    setClock();
    const fixture = await pathGoalFixture();

    await studyFirstBlock(fixture);

    const { goal } = fixture;

    await expect(readNext(goal.id)).resolves.toMatchObject({ nextKey: practiceKey(fixture) });

    const start = () => startedStop({ goalId: goal.id, stopKey: practiceKey(fixture) });
    const [first, second] = await Promise.all([start(), start()]);

    expect(first.opening).toStrictEqual(second.opening);

    await expect(readNext(goal.id)).resolves.toMatchObject({ nextKey: practiceKey(fixture) });
  });

  it("asks about what the block taught, ends it and tells its story what was earned", async () => {
    setClock();
    const fixture = await pathGoalFixture();
    const { goal, items, lessons, skills } = fixture;

    await settleItems({ ids: [pick(items, 0).id], status: "skipped" });
    await settleItems({ ids: items.slice(1, 3).map(({ id }) => id) });

    const visual = brazilRegionsMapFixture();

    const map = await itemSetFixture({
      content: { source: null, text: null, title: visual.title, visual },
      kind: "chart",
    });

    const [, kept] = await Promise.all(
      [0, 1, 3].map((index, setPosition) =>
        itemFixture({ setId: map.id, setPosition, skillId: pick(skills, index).id }),
      ),
    );

    const { opening, stop } = await startedStop({ goalId: goal.id, stopKey: practiceKey(fixture) });

    if (opening.kind !== "session" || !opening.blockId) {
      throw new Error("Expected the practice to open on the session screen");
    }

    const block = foundRow(
      await db.query.studySessionBlocks.findFirst({ where: { id: opening.blockId } }),
    );

    const taught = new Set(skills.slice(1, 3).map((skill) => skill.id));

    const asked = await db.query.items.findMany({
      where: { id: { in: getBlockItemIds(readBlockPayload(block)) } },
    });

    expect(block).toMatchObject({ kind: "practice", status: "active" });
    expect(stop).toMatchObject({ kind: "practice", questions: 6, status: "active" });
    expect(asked).toHaveLength(6);
    expect(asked.every((item) => taught.has(item.skillId))).toBe(true);

    const detail = await getStudyBlock({ blockId: block.id, sessionId: block.sessionId });

    expect(
      detail.status === "ready" && detail.detail.questions.filter((question) => question.set),
    ).toMatchObject([{ itemId: kept?.id, set: { count: 1, id: map.id, position: 0, visual } }]);

    const { completion } = await playBlock({
      blockId: opening.blockId,
      sessionId: opening.sessionId,
    });

    const finished = completion.story?.beats.at(-1);

    await expect(
      db.query.studySessionBlocks.findFirst({ where: { id: opening.blockId } }).then(foundRow),
    ).resolves.toMatchObject({ finishedOn: PATH_TODAY, status: "completed" });

    expect(finished).toMatchObject({
      brainPower: expect.any(Number),
      kind: "block",
      lessonsDone: 2,
      nextKind: "lesson",
      stops: [
        { kind: "lesson", status: "skipped" },
        { kind: "lesson", status: "done" },
        { kind: "lesson", status: "done" },
        { kind: "practice", status: "done" },
      ],
      title: "How shares work",
    });

    expect(completion.goalNext).toMatchObject({
      nextKey: `lesson:${lessons[3]?.id}`,
      stage: { lessonsDone: 2, lessonsTotal: 8 },
      status: "study",
    });

    const replay = await finishStudyBlock({
      blockId: opening.blockId,
      input: { timeZone: PATH_ZONE },
      sessionId: opening.sessionId,
    });

    const story = await getStudyBlockStory({
      blockId: opening.blockId,
      sessionId: opening.sessionId,
    });

    expect(replay.status === "ready" && replay.completion.story?.beats.at(-1)).toStrictEqual(
      finished,
    );

    expect(story.status === "ready" && story.story.beats.at(-1)).toStrictEqual(finished);
  });

  it("is named by the chapter it closes, not by a review it opens with", async () => {
    setClock();

    const { goal, items, skills } = await pathGoalFixture({
      chapters: [
        { lessons: 3, title: "What you own when you buy a share" },
        { lessons: 3, title: "When ownership is diluted" },
        { lessons: 3, title: "How trading works" },
      ],
    });

    const practice = pick(
      items.filter(({ kind }) => kind === "practice"),
      1,
    );

    await settleItems({
      ids: items.flatMap(({ id, position }) => (position < practice.position ? [id] : [])),
    });

    await dueSkillFixture({ skillId: pick(skills, 0).id, userId: goal.userId });

    const { nextKey } = await readNext(goal.id);
    const { opening } = await startedStop({ goalId: goal.id, stopKey: nextKey ?? "" });

    const read =
      opening.kind === "session" && opening.blockId
        ? await getStudyBlock({ blockId: opening.blockId, sessionId: opening.sessionId })
        : null;

    expect(read?.status === "ready" && read.detail.block).toMatchObject({
      capsules: [{ title: expect.not.stringMatching("When ownership is diluted") }],
      kind: "practice",
      title: "When ownership is diluted",
    });
  });

  it("asks the lessons' own questions moments after they were answered when there are no others", async () => {
    setClock();
    const fixture = await pathGoalFixture({ ownQuestionsOnly: true });

    await studyFirstBlock(fixture);

    const { opening } = await startedStop({
      goalId: fixture.goal.id,
      stopKey: practiceKey(fixture),
    });

    const block = foundRow(
      await db.query.studySessionBlocks.findFirst({
        where: { id: opening.kind === "session" ? (opening.blockId ?? "") : "" },
      }),
    );

    const asked = await db.query.items.findMany({
      where: { id: { in: getBlockItemIds(readBlockPayload(block)) } },
    });

    expect(asked.map((item) => item.skillId).toSorted()).toStrictEqual(
      fixture.skills
        .slice(0, 3)
        .map((skill) => skill.id)
        .toSorted(),
    );
  });

  it("opens with nothing answered when an earlier practice that day asked about the same skill", async () => {
    setClock();
    const fixture = await pathGoalFixture({ ownQuestionsOnly: true });
    const { goal, items, lessons, skills } = fixture;

    await lessonSkillFixture({ lessonId: pick(lessons, 3).id, skillId: pick(skills, 0).id });
    await studyFirstBlock(fixture);

    const first = await startedStop({ goalId: goal.id, stopKey: practiceKey(fixture) });

    if (first.opening.kind !== "session" || !first.opening.blockId) {
      throw new Error("Expected the first practice to open on the session screen");
    }

    await playBlock({ blockId: first.opening.blockId, sessionId: first.opening.sessionId });

    const second = pick(
      items.filter(({ kind }) => kind === "practice"),
      1,
    );

    await settleItems({
      ids: items.flatMap(({ id, kind, position }) =>
        kind === "lesson" && position < second.position ? [id] : [],
      ),
    });

    const { nextKey } = await readNext(goal.id);

    expect(nextKey).toBe(`practice:lesson:${pick(lessons, 3).id}`);

    const { opening } = await startedStop({ goalId: goal.id, stopKey: nextKey ?? "" });

    const read =
      opening.kind === "session" && opening.blockId
        ? await getStudyBlock({ blockId: opening.blockId, sessionId: opening.sessionId })
        : null;

    if (read?.status !== "ready") {
      throw new Error("Expected the second practice to open on the session screen");
    }

    expect(read.detail.block.answered).toBe(0);
    expect(read.detail.questions.length).toBeGreaterThan(0);
  });

  it("asks again what an earlier practice that day answered when its skill has nothing else", async () => {
    setClock();
    const fixture = await pathGoalFixture({ ownQuestionsOnly: true });
    const { goal, items, lessons, skills } = fixture;
    const shared = pick(skills, 0).id;

    await db
      .delete(tables.items)
      .where(
        matching.items({
          skillId: { in: skills.flatMap(({ id }) => (id === shared ? [] : [id])) },
        }),
      );

    await Promise.all([
      lessonSkillFixture({ lessonId: pick(lessons, 3).id, skillId: shared }),
      ...Array.from({ length: 5 }, () =>
        itemFixture({ content: choiceItemContent(), skillId: shared }),
      ),
    ]);

    await studyFirstBlock(fixture);

    const first = await startedStop({ goalId: goal.id, stopKey: practiceKey(fixture) });

    if (first.opening.kind !== "session" || !first.opening.blockId) {
      throw new Error("Expected the first practice to open on the session screen");
    }

    const { itemIds: answered } = await playBlock({
      blockId: first.opening.blockId,
      right: false,
      sessionId: first.opening.sessionId,
    });

    const second = pick(
      items.filter(({ kind }) => kind === "practice"),
      1,
    );

    await settleItems({
      ids: items.flatMap(({ id, kind, position }) =>
        kind === "lesson" && position < second.position ? [id] : [],
      ),
    });

    const { nextKey } = await readNext(goal.id);

    expect(nextKey).toBe(`practice:lesson:${pick(lessons, 3).id}`);

    const { opening } = await startedStop({ goalId: goal.id, stopKey: nextKey ?? "" });

    if (opening.kind !== "session" || !opening.blockId) {
      throw new Error("Expected the second practice to open on the session screen");
    }

    const read = await getStudyBlock({ blockId: opening.blockId, sessionId: opening.sessionId });

    if (read.status !== "ready") {
      throw new Error("Expected the second practice to open on the session screen");
    }

    expect(read.detail.block.answered).toBe(0);

    expect(read.detail.questions.map(({ itemId }) => itemId).toSorted()).toStrictEqual(
      answered.toSorted(),
    );

    await playBlock({ blockId: opening.blockId, sessionId: opening.sessionId });

    const answers = await db.query.attempts.findMany({
      columns: { isCorrect: true },
      where: {
        fromLesson: false,
        itemId: { in: [...answered] },
        studySessionId: opening.sessionId,
      },
    });

    expect(answers.filter(({ isCorrect }) => isCorrect)).toHaveLength(answered.length);
    expect(answers.filter(({ isCorrect }) => !isCorrect)).toHaveLength(answered.length);
  });

  it("has its questions written when there are too few, and stays due until there are some", async () => {
    setClock();
    const fixture = await pathGoalFixture({ ownQuestionsOnly: true });
    const { goal, skills } = fixture;
    const taught = skills.slice(0, 3).map((skill) => skill.id);
    const stopKey = practiceKey(fixture);

    await studyFirstBlock(fixture);
    await db.delete(tables.items).where(matching.items({ skillId: { in: [...taught] } }));

    const start = (afterWriting?: boolean) =>
      startStop({ afterWriting, goalId: goal.id, stopKey, timeZone: PATH_ZONE });

    await expect(start()).resolves.toMatchObject({
      status: "writingNeeded",
      writing: {
        kind: "questions",
        request: { writes: [{ questionsPerSkill: 2, skillIds: expect.arrayContaining(taught) }] },
      },
    });

    await expect(start(true)).resolves.toStrictEqual({ status: "questionsNeeded" });
    await expect(readNext(goal.id)).resolves.toMatchObject({ nextKey: stopKey });

    await itemFixture({ content: choiceItemContent(), skillId: pick(taught, 0) });

    await expect(start(true)).resolves.toMatchObject({
      status: "started",
      stop: { key: stopKey, questions: 1 },
    });
  });
});
