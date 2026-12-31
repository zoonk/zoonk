import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { writingPromptRunFixture } from "../exams/essays/_test-utils/writing-prompt-run";
import { readBlockPayload } from "../sessions/block-payload";
import { mockBlueprintFixture } from "./_test-utils/mock-blueprint";
import {
  PATH_NOW,
  PATH_TODAY,
  PATH_ZONE,
  pathGoalFixture,
  pick,
  settleItems,
} from "./_test-utils/path-goal";
import { readNext, skippedStop, startedStop } from "./_test-utils/play-stop";
import { writePrompt } from "./_test-utils/writing-prompt";
import { startStop } from "./start-stop";

const FIRST_TASK = 15;
const STUDIED = FIRST_TASK + 3;
const ESSAY_KEY = `essay:${STUDIED}`;

const objective = { day: null, kind: "objective", minutes: 30, name: "Math", questions: 18 };

const written = {
  day: null,
  kind: "written",
  minutes: 70,
  name: "Written test",
  questions: 1,
  tasks: [{ count: 1, description: "Explain a cause", key: "short", lines: 20, points: 70 }],
};

const IN_THREE_WEEKS = new Date(PATH_TODAY.getTime() + 21 * MS_PER_DAY);
const IN_THREE_MONTHS = new Date(PATH_TODAY.getTime() + 90 * MS_PER_DAY);

/** An exam goal 18 lessons in, whose all-topic test came yesterday. */
async function essayGoalFixture({
  targetDate = IN_THREE_WEEKS,
  writes = true,
}: { targetDate?: Date | null; writes?: boolean } = {}) {
  freezeClock(PATH_NOW);

  const sections = writes ? [objective, written] : [objective];

  const blueprint = await mockBlueprintFixture({
    sections,
    timeLimitMinutes: sections.reduce((sum, section) => sum + section.minutes, 0),
    totalQuestions: sections.reduce((sum, section) => sum + section.questions, 0),
  });

  const fixture = await pathGoalFixture({
    chapters: [1, 2, 3].map((part) => ({ lessons: 8, title: `Algebra ${part}` })),
    goal: { examBlueprintId: blueprint.id, kind: "exam", targetDate },
  });

  const { goal, items } = fixture;

  const next = pick(
    items.filter(({ kind }) => kind === "lesson"),
    STUDIED,
  );

  await settleItems({
    ids: items.filter((item) => item.position < next.position).map(({ id }) => id),
  });

  const session = await studySessionFixture({
    goalId: goal.id,
    localDate: new Date(PATH_TODAY.getTime() - MS_PER_DAY),
    userId: goal.userId,
  });

  await studySessionBlockFixture({
    completedAt: new Date(PATH_NOW.getTime() - MS_PER_DAY),
    kind: "practice",
    payload: { longTask: { kind: "test", lessons: FIRST_TASK } },
    sessionId: session.id,
    status: "completed",
  });

  return { ...fixture, nextLessonKey: `lesson:${next.lessonId}` };
}

describe("an essay between two blocks", () => {
  it("never comes up once the learner skipped all the writing", async () => {
    const { goal, nextLessonKey } = await essayGoalFixture();

    await db
      .update(tables.plans)
      .set({ settings: { skippedAreas: ["Written test"] } })
      .where(eq(tables.plans.goalId, goal.id));

    await expect(readNext(goal.id)).resolves.toMatchObject({ nextKey: nextLessonKey });
  });

  it("shows the written test's name and length before Start, asks for its prompt, then starts that task", async () => {
    const { goal, user } = await essayGoalFixture();
    const next = await readNext(goal.id);

    expect(next).toMatchObject({ block: { kind: "longTask" }, nextKey: ESSAY_KEY });

    expect(next.block.stops).toMatchObject([
      {
        canSkip: true,
        key: ESSAY_KEY,
        kind: "essay",
        minutes: written.minutes,
        title: written.name,
      },
    ]);

    const input = { count: 1, goalId: goal.id, taskKey: "short", userId: user.id };
    const start = { goalId: goal.id, stopKey: ESSAY_KEY, timeZone: PATH_ZONE };

    await expect(startStop(start)).resolves.toMatchObject({
      status: "writingNeeded",
      writing: { input, kind: "essay" },
    });

    await expect(
      db.$count(
        tables.studySessionBlocks,
        matching.studySessionBlocks({ kind: "produce", session: { goalId: goal.id } }),
      ),
    ).resolves.toBe(0);

    writePrompt();
    const prompt = await writingPromptRunFixture(input);
    await prompt.write();

    const { opening, stop } = await startedStop(start);
    const blockId = opening.kind === "essay" ? opening.blockId : "";
    const block = foundRow(await db.query.studySessionBlocks.findFirst({ where: { id: blockId } }));

    expect(stop).toMatchObject({ kind: "essay", status: "active", title: written.name });

    expect(block).toMatchObject({
      estimatedMinutes: written.minutes,
      kind: "produce",
      status: "active",
    });

    expect(readBlockPayload(block).writing).toMatchObject({ taskKey: "short" });
  });

  it("starts on a second try whose prompt still isn't written, so its own screen asks for it", async () => {
    const { goal } = await essayGoalFixture();

    await expect(
      startStop({ afterWriting: true, goalId: goal.id, stopKey: ESSAY_KEY, timeZone: PATH_ZONE }),
    ).resolves.toMatchObject({ opening: { kind: "essay" }, status: "started" });
  });

  it("is passed for good by a skip, which goes on to the next lessons", async () => {
    const { goal, nextLessonKey } = await essayGoalFixture();

    await expect(skippedStop({ goalId: goal.id, stopKey: ESSAY_KEY })).resolves.toMatchObject({
      next: { block: { kind: "lessons" }, nextKey: nextLessonKey },
    });

    await expect(readNext(goal.id)).resolves.toMatchObject({ nextKey: nextLessonKey });
  });

  it("comes a week after the last answer they handed in, whatever they only opened since", async () => {
    const { goal, nextLessonKey, user } = await essayGoalFixture();

    await db
      .insert(tables.writingAdmissions)
      .values({ extra: false, id: randomUUID(), localDate: PATH_TODAY, userId: user.id });

    await expect(readNext(goal.id)).resolves.toMatchObject({ nextKey: ESSAY_KEY });

    await attemptFixture({ answer: { writing: {} }, answeredAt: PATH_NOW, userId: user.id });

    await expect(readNext(goal.id)).resolves.toMatchObject({ nextKey: nextLessonKey });
  });

  it.each([
    ["asks no written answer", { writes: false }],
    ["is three months away", { targetDate: IN_THREE_MONTHS }],
    ["has no date", { targetDate: null }],
  ])("never comes while the exam %s", async (_, exam) => {
    const { goal, nextLessonKey } = await essayGoalFixture(exam);

    await expect(readNext(goal.id)).resolves.toMatchObject({ nextKey: nextLessonKey });
  });
});
