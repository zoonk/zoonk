import { db, eq, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { type StoryBeat } from "../sessions/completion-story-contract";
import { getStudyBlockStory } from "../sessions/get-study-block-story";
import { getLearn } from "../view-models/learn/get-learn";
import { PATH_NOW, PATH_ZONE, pathGoalFixture, pick, settleItems } from "./_test-utils/path-goal";
import { playLesson, skippedStop } from "./_test-utils/play-stop";
import { startStop } from "./start-stop";

type Fixture = Awaited<ReturnType<typeof pathGoalFixture>>;

function findEnd(beats: readonly StoryBeat[]) {
  return beats.find((beat) => beat.kind === "block") ?? null;
}

/** Studies the plan's lesson at `index` as its learner does, and answers what its story told. */
async function study({ chapters, goal }: Fixture, index: number) {
  const { lesson, steps } = pick(
    chapters.flatMap(({ rows }) => rows),
    index,
  );

  const started = await startStop({
    goalId: goal.id,
    stopKey: `lesson:${lesson.id}`,
    timeZone: PATH_ZONE,
  });

  const opening = started.status === "started" ? started.opening : null;

  if (opening?.kind !== "lesson") {
    throw new Error(`Expected the lesson to start, got ${JSON.stringify(started)}`);
  }

  const { blockId, sessionId } = opening;
  await playLesson({ lessonId: lesson.id, sessionId, steps });

  const readBeats = async () => {
    const read = await getStudyBlockStory({ blockId, sessionId, timeZone: PATH_ZONE });
    return read.status === "ready" ? read.story.beats : [];
  };

  return { beats: await readBeats(), readBeats };
}

/** Marks the plan's lessons at `indexes` studied before, without playing them. */
function settleLessons({ items, lessons }: Fixture, indexes: readonly number[]) {
  const ids = new Set(indexes.map((index) => pick(lessons, index).id));

  return settleItems({
    ids: items.flatMap(({ id, lessonId }) => (lessonId && ids.has(lessonId) ? [id] : [])),
  });
}

async function readProgress(goalId: string) {
  const read = await getLearn({ goalId });
  return read.status === "ready" ? read.learn.progress : null;
}

/** Nine lessons in stages of two, four and three, with the Trickster after the last. */
describe("a stage's end", () => {
  it("plays with the stage's last lesson, and tells the same story after the learner went on", async () => {
    freezeClock(PATH_NOW);
    const fixture = await pathGoalFixture({ goal: { displayName: "Stock market" } });
    await settleLessons(fixture, [0, 1, 2, 3]);

    const middle = await study(fixture, 4);

    expect(findEnd(middle.beats)).toBeNull();

    expect(middle.beats[0]).toMatchObject({
      stage: { before: 2, goalLessonsDone: 5, lessonsDone: 3, lessonsTotal: 4, number: 2 },
    });

    const last = await study(fixture, 5);
    const end = findEnd(last.beats);

    expect(end).toMatchObject({
      lessonsDone: 4,
      nextKind: "lesson",
      stage: {
        goal: {
          after: 6 / 9,
          before: 2 / 9,
          displayName: "Stock market",
          kind: fixture.goal.kind,
          level: null,
        },
        number: 2,
        road: {
          current: { number: 3 },
          stages: [{ state: "done" }, { state: "done" }, { state: "current" }],
          total: 3,
        },
      },
      title: "How shares work",
    });

    await expect(readProgress(fixture.goal.id)).resolves.toMatchObject({ value: 6 / 9 });

    await study(fixture, 6);

    expect(findEnd(await last.readBeats())).toStrictEqual(end);
  });

  it("doesn't wait for the Trickster, who comes next on the road", async () => {
    freezeClock(PATH_NOW);
    const fixture = await pathGoalFixture();
    await settleLessons(fixture, [0, 1, 2, 3, 4, 5, 6, 7]);

    const { beats } = await study(fixture, 8);

    expect(beats[0]).toMatchObject({ stage: { end: { kind: "trickster", state: "todo" } } });

    expect(findEnd(beats)).toMatchObject({
      nextKind: "trickster",
      stage: { number: 3, road: { current: { number: 3 } } },
    });

    expect(findEnd(beats)?.stage?.road.stages.at(-1)).toMatchObject({
      closer: { kind: "trickster", state: "current" },
      state: "done",
    });

    expect(beats.map(({ kind }) => kind)).not.toContain("nextLevel");
  });

  it("ends the road at the goal's end when the Trickster was beaten before", async () => {
    freezeClock(PATH_NOW);
    const fixture = await pathGoalFixture({ chapters: [{ lessons: 1, title: "One" }] });
    await settleItems({ ids: [pick(fixture.items, 1).id] });

    const { beats } = await study(fixture, 0);

    expect(findEnd(beats)).toMatchObject({
      nextKind: null,
      stage: { goal: { after: 1, before: 0 }, number: 1, road: { current: null, total: 1 } },
    });
  });

  it("keeps the learner's own place when they studied the stage ahead of it, once each", async () => {
    freezeClock(PATH_NOW);
    const fixture = await pathGoalFixture();
    await settleLessons(fixture, [0, 2, 3, 4]);

    const ahead = await study(fixture, 5);

    expect(findEnd(ahead.beats)).toMatchObject({
      stage: { goal: { after: 5 / 9, before: 1 / 9 }, number: 2, road: { current: { number: 1 } } },
    });

    const behind = await study(fixture, 1);

    expect(findEnd(behind.beats)).toMatchObject({
      stage: { goal: { after: 6 / 9, before: 4 / 9 }, number: 1, road: { current: { number: 3 } } },
    });
  });

  it("plays once a skip leaves the stage with nothing to do, unless nothing was studied in it", async () => {
    freezeClock(PATH_NOW);
    const fixture = await pathGoalFixture();
    await settleLessons(fixture, [2, 3, 4]);

    const skip = (index: number) =>
      skippedStop({
        goalId: fixture.goal.id,
        stopKey: `lesson:${pick(fixture.lessons, index).id}`,
      });

    const { story } = await skip(5);

    expect(findEnd(story?.beats ?? [])).toMatchObject({
      lessonsDone: 3,
      stage: { goal: { after: 3 / 8, before: 0 }, number: 2 },
    });

    await skip(6);
    await skip(7);

    await expect(skip(8)).resolves.toMatchObject({ story: null });

    // A skipped lesson studied later adds to its stage, which ended before.
    const { beats } = await study(fixture, 5);

    expect(findEnd(beats)).toBeNull();
    expect(beats[0]).toMatchObject({ stage: { before: 3, lessonsDone: 4, number: 2 } });
  });

  it("counts a language's own level, still named once its last lesson moves the learner on", async () => {
    freezeClock(PATH_NOW);

    const fixture = await pathGoalFixture({
      chapters: [
        { lessons: 2, title: "Saying hello" },
        { lessons: 2, title: "Asking the way" },
      ],
      goal: { kind: "language", targetLanguage: "it" },
    });

    await Promise.all(
      fixture.chapters.flatMap(({ rows }, index) =>
        rows.map(({ skill }) =>
          db
            .update(tables.skills)
            .set({ cefrLevel: index === 0 ? "A1" : "A2" })
            .where(eq(tables.skills.id, skill.id)),
        ),
      ),
    );

    await settleLessons(fixture, [0]);

    const { beats } = await study(fixture, 1);

    expect(findEnd(beats)).toMatchObject({
      stage: { goal: { after: 1, before: 0, level: "A1" }, number: 1 },
    });

    await expect(readProgress(fixture.goal.id)).resolves.toMatchObject({ level: "A2", value: 0 });
  });

  it("gives a quick explanation its end with no road", async () => {
    freezeClock(PATH_NOW);

    const fixture = await pathGoalFixture({
      chapters: [{ lessons: 2, title: "Why the sky is blue" }],
      goal: { kind: "explain" },
    });

    await settleLessons(fixture, [0]);

    const { beats } = await study(fixture, 1);

    expect(findEnd(beats)).toMatchObject({
      lessonsDone: 2,
      stage: null,
      title: "Why the sky is blue",
    });
  });
});
