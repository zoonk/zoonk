import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { languageConversationFixture } from "@zoonk/testing/fixtures/language";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { describe, expect, it } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { settleConversation } from "../language/conversations/_utils/settle-conversation";
import { loadPlanAtToken } from "../plans/_utils/plan-token";
import { decidePathChange } from "../plans/path/decide-path-change";
import { applyPathEdit } from "../plans/path/edit-path";
import { refreshGoalPath } from "../plans/refresh-goal-path";
import { readBlockPayload } from "../sessions/block-payload";
import { PATH_NOW, PATH_ZONE, pathGoalFixture, pick, settleItems } from "./_test-utils/path-goal";
import { playLesson, readNext, skippedStop, startedStop } from "./_test-utils/play-stop";
import { getGoalNext } from "./get-goal-next";
import { startStop } from "./start-stop";

/** The learner is at the call that asks about the first three stages, or about a plan's only one. */
async function studiedUnits({ plus, whole = false }: { plus: boolean; whole?: boolean }) {
  const units = ["Greetings", "At the market", "At the café"];

  const fixture = await pathGoalFixture({
    chapters: whole
      ? [{ lessons: 2, title: "At the café" }]
      : [
          ...units.map((title) => ({ lessons: 2, title })),
          { lessons: 8, title: "At the station" },
          { lessons: 2, title: "At the doctor" },
        ],
    goal: { kind: "language", targetLanguage: "es" },
  });

  const { items, user } = fixture;
  const subscription = plus ? await subscriptionFixture({ referenceId: user.id }) : null;

  const unit = foundRow(
    fixture.chapters.find(({ chapter }) => chapter.title === "At the café"),
  ).chapter;

  const closer = foundRow(items.find(({ kind }) => kind === "checkpoint"));
  const studied = items.filter(({ position }) => position < closer.position);

  await Promise.all([
    settleItems({ ids: studied.map(({ id }) => id) }),
    db.insert(tables.userProgress).values({ userId: user.id }),
  ]);

  return {
    ...fixture,
    callKey: `checkpoint:lesson:${studied.at(-2)?.lessonId}`,
    closer,
    subscription,
    unit,
  };
}

async function finishCall({
  blockId,
  chapterId,
  goalId,
  met,
  userId,
}: {
  blockId: string | null;
  chapterId: string;
  goalId: string;
  met: string[];
  userId: string;
}) {
  const reviewRunId = `wrun_${crypto.randomUUID()}`;

  const { id } = await languageConversationFixture({
    chapterId,
    goalId,
    kind: blockId ? "checkpoint" : "practice",
    language: "en",
    minutes: 1,
    reviewRunId,
    scenario: {},
    startedAt: PATH_NOW,
    studyBlockId: blockId,
    targetLanguage: "es",
    titleSnapshot: "At the café",
    userId,
  });

  const row = foundRow(
    await db.query.languageConversations.findFirst({
      where: { id },
      with: { chapter: { columns: { id: true, title: true } } },
    }),
  );

  await settleConversation({
    checkpointKind: "weekly",
    feedback: null,
    objectivesMet: [],
    reviewRunId,
    row,
    speakingEvidence: null,
    spoke: true,
    spokenSeconds: 60,
    testParts: null,
    timeZone: PATH_ZONE,
    unitEvidence: met.length >= 2,
    userId,
  });
}

describe("a language's call", () => {
  it("comes after the third stage for a learner with Plus, and never for one without it", async () => {
    freezeClock(PATH_NOW);
    const { callKey, closer, goal, user } = await studiedUnits({ plus: false });
    const free = await readNext(goal.id);

    expect(free.nextKey).toMatch(/^lesson:/u);
    expect(free.block.stops.map((stop) => stop.kind)).not.toContain("practice");

    await subscriptionFixture({ referenceId: user.id });

    const plus = await readNext(goal.id);

    expect(plus.nextKey).toBe(callKey);
    expect(plus.block.stops.at(-1)).toMatchObject({ kind: "call", planItemId: closer.id });
  });

  it.each([
    { plus: true, skipped: 0 },
    { plus: true, skipped: 3 },
    { plus: false, skipped: 1 },
  ])(
    "stays next once its lessons are over, and is left behind for good without Plus (plus: $plus, skipped: $skipped)",
    async ({ plus, skipped }) => {
      freezeClock(PATH_NOW);

      const { chapters, goal, items, user } = await pathGoalFixture({
        chapters: [
          ...["Greetings", "At the market", "At the café"].map((title) => ({ lessons: 2, title })),
          { lessons: 8, title: "At the station" },
        ],
        goal: { kind: "language", targetLanguage: "es" },
      });

      await db.insert(tables.userProgress).values({ userId: user.id });

      if (plus) {
        await subscriptionFixture({ referenceId: user.id });
      }

      const studied = chapters.slice(0, 3).flatMap(({ rows }) => rows);
      const closer = foundRow(items.find(({ kind }) => kind === "checkpoint"));

      await skippedStop({ goalId: goal.id, stopKey: `lesson:${pick(studied, skipped).lesson.id}` });

      for (const [index, { lesson, steps }] of studied.entries()) {
        if (index !== skipped) {
          // oxlint-disable-next-line no-await-in-loop -- One lesson at a time, as a learner plays them.
          await playLesson({ lessonId: lesson.id, steps });
        }
      }

      if (!plus) {
        await subscriptionFixture({ referenceId: user.id });
      }

      const next = await readNext(goal.id);

      expect({
        block: next.block.title,
        next: next.block.stops.find((stop) => stop.key === next.nextKey)?.kind,
      }).toStrictEqual(
        plus ? { block: "At the café", next: "call" } : { block: "At the station", next: "lesson" },
      );

      await expect(
        db.query.planItems.findFirst({ where: { id: closer.id } }).then(foundRow),
      ).resolves.toMatchObject({ kind: "checkpoint", status: plus ? "todo" : "skipped" });
    },
  );

  it("opens the call on its own screen once, and moves on from it when Plus lapsed before it began", async () => {
    freezeClock(PATH_NOW);
    const { callKey, closer, goal, subscription, unit } = await studiedUnits({ plus: true });
    const start = () => startStop({ goalId: goal.id, stopKey: callKey, timeZone: PATH_ZONE });
    const [first] = await Promise.all([start(), start()]);

    const block = foundRow(
      await db.query.studySessionBlocks.findFirst({ where: { session: { goalId: goal.id } } }),
    );

    expect(first).toMatchObject({
      opening: { blockId: block.id, kind: "checkpoint" },
      status: "started",
      stop: { blockId: block.id, kind: "call", planItemId: closer.id, status: "todo" },
    });

    expect(block).toMatchObject({ startedAt: null, status: "active" });

    expect(readBlockPayload(block)).toMatchObject({
      checkpoint: { call: true, kind: "weekly", unitCall: { chapterId: unit.id } },
      planItemId: closer.id,
    });

    await expect(
      db.$count(
        tables.studySessionBlocks,
        matching.studySessionBlocks({ session: { goalId: goal.id } }),
      ),
    ).resolves.toBe(1);

    await db
      .delete(tables.subscriptions)
      .where(eq(tables.subscriptions.id, foundRow(subscription).id));

    const next = await readNext(goal.id);

    expect(next.block.stops.map((stop) => stop.key)).not.toContain(callKey);
    expect(next.nextKey).toMatch(/^lesson:/u);
    await expect(start()).resolves.toMatchObject({ status: "changed" });
  });

  it("is over once its call is finished, won or not, and stays over without Plus", async () => {
    freezeClock(PATH_NOW);
    const { callKey, closer, goal, subscription, unit, user } = await studiedUnits({ plus: true });
    const { opening } = await startedStop({ goalId: goal.id, stopKey: callKey });

    await finishCall({
      blockId: opening.kind === "checkpoint" ? opening.blockId : null,
      chapterId: unit.id,
      goalId: goal.id,
      met: [],
      userId: user.id,
    });

    await db
      .delete(tables.subscriptions)
      .where(eq(tables.subscriptions.id, foundRow(subscription).id));

    await refreshGoalPath({ goalId: goal.id });

    await expect(
      db.query.planItems.findFirst({ where: { id: closer.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "done" });

    await expect(readNext(goal.id)).resolves.toMatchObject({ block: { title: "At the station" } });
  });

  it("is over once the learner talks about its unit in a call of their own, which can finish the goal", async () => {
    freezeClock(PATH_NOW);

    const { callKey, goal, unit, user } = await studiedUnits({ plus: true, whole: true });

    await finishCall({
      blockId: null,
      chapterId: unit.id,
      goalId: goal.id,
      met: ["Ordered a coffee"],
      userId: user.id,
    });

    await expect(getGoalNext({ goalId: goal.id })).resolves.toMatchObject({
      next: { fights: [], status: "finished" },
    });

    await expect(
      startStop({ goalId: goal.id, stopKey: callKey, timeZone: PATH_ZONE }),
    ).resolves.toMatchObject({ status: "changed" });
  });

  it("lets the chapter the learner asks for go first, and comes back when they undo it", async () => {
    freezeClock(PATH_NOW);
    const { callKey, chapters, goal } = await studiedUnits({ plus: true });
    const asked = pick(chapters, 4);

    const edit = await applyPathEdit({
      context: foundRow(await loadPlanAtToken(goal.id)),
      operations: [
        {
          kind: "moveChapters",
          moves: [
            {
              skillIds: asked.rows.map(({ skill }) => skill.id),
              title: asked.chapter.title,
              to: "next",
            },
          ],
        },
      ],
    });

    await expect(readNext(goal.id)).resolves.toMatchObject({
      block: { title: asked.chapter.title },
      nextKey: `lesson:${pick(asked.rows, 0).lesson.id}`,
    });

    await decidePathChange({
      changeId: edit.status === "applied" ? edit.changeId : "",
      decision: { status: "undone" },
      goalId: goal.id,
    });

    await expect(readNext(goal.id)).resolves.toMatchObject({ nextKey: callKey });
  });

  it("can be passed over, the call under way included", async () => {
    freezeClock(PATH_NOW);
    const { callKey, goal } = await studiedUnits({ plus: true, whole: true });

    await startedStop({ goalId: goal.id, stopKey: callKey });

    await expect(skippedStop({ goalId: goal.id, stopKey: callKey })).resolves.toMatchObject({
      next: { status: "finished" },
    });

    await expect(
      db.query.studySessionBlocks
        .findFirst({ where: { session: { goalId: goal.id } } })
        .then(foundRow),
    ).resolves.toMatchObject({ status: "skipped" });
  });

  it("earns the stage's glasses when passing over its last stop completes it", async () => {
    freezeClock(PATH_NOW);
    const { callKey, goal, user } = await studiedUnits({ plus: true, whole: true });

    await skippedStop({ goalId: goal.id, stopKey: callKey });

    await expect(
      db.query.milestones.findMany({
        columns: { key: true },
        orderBy: { key: "asc" },
        where: { userId: user.id },
      }),
    ).resolves.toStrictEqual([{ key: "monocle" }, { key: "star" }]);
  });
});
