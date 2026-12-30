import { db, eq, foundRow, jsonAt, matching, tables } from "@zoonk/db";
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

async function studiedUnit({ plus, units = 2 }: { plus: boolean; units?: number }) {
  const fixture = await pathGoalFixture({
    chapters: ["At the café", "At the station", "At the market"]
      .slice(0, units)
      .map((title) => ({ lessons: 2, title })),
    goal: { kind: "language", targetLanguage: "es" },
  });

  const { items, user } = fixture;
  const subscription = plus ? await subscriptionFixture({ referenceId: user.id }) : null;
  const unit = pick(fixture.chapters, 0).chapter;
  const [first, second] = items;
  const closer = pick(items, 2);

  await Promise.all([
    settleItems({ ids: [first?.id ?? "", second?.id ?? ""] }),
    db.insert(tables.userProgress).values({ userId: user.id }),
  ]);

  return {
    ...fixture,
    callKey: `checkpoint:lesson:${first?.lessonId}`,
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

  return db.query.learningEvents
    .findFirst({ where: { RAW: (event) => jsonAt(event.contentIds, ["conversationId"]).eq(id) } })
    .then(foundRow);
}

describe("what closes a language unit", () => {
  it("is a call for a learner with Plus, and nothing for one without it", async () => {
    freezeClock(PATH_NOW);
    const { callKey, closer, goal, user } = await studiedUnit({ plus: false });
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
    "stays next once its unit is over, and is left behind for good without Plus (plus: $plus, skipped: $skipped)",
    async ({ plus, skipped }) => {
      freezeClock(PATH_NOW);

      const { chapters, goal, items, user } = await pathGoalFixture({
        chapters: ["At the café", "At the station"].map((title) => ({ lessons: 4, title })),
        goal: { kind: "language", targetLanguage: "es" },
      });

      await db.insert(tables.userProgress).values({ userId: user.id });

      if (plus) {
        await subscriptionFixture({ referenceId: user.id });
      }

      const unit = pick(chapters, 0);
      const closer = pick(items, 4);

      await skippedStop({
        goalId: goal.id,
        stopKey: `lesson:${pick(unit.rows, skipped).lesson.id}`,
      });

      for (const [index, { lesson, steps }] of unit.rows.entries()) {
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
    const { callKey, closer, goal, subscription, unit } = await studiedUnit({ plus: true });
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
    const { callKey, closer, goal, subscription, unit, user } = await studiedUnit({ plus: true });
    const { opening } = await startedStop({ goalId: goal.id, stopKey: callKey });

    const event = await finishCall({
      blockId: opening.kind === "checkpoint" ? opening.blockId : null,
      chapterId: unit.id,
      goalId: goal.id,
      met: [],
      userId: user.id,
    });

    expect(event.contentIds).toMatchObject({
      ending: {
        finishedBlock: {
          lessonsDone: 2,
          stops: [{ kind: "lesson" }, { kind: "lesson" }, { kind: "call", status: "done" }],
        },
        stageWon: null,
      },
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

    const { callKey, goal, unit, user } = await studiedUnit({ plus: true, units: 1 });

    const event = await finishCall({
      blockId: null,
      chapterId: unit.id,
      goalId: goal.id,
      met: ["Ordered a coffee"],
      userId: user.id,
    });

    expect(event.contentIds).toMatchObject({
      ending: {
        finishedBlock: null,
        stageWon: { by: "call", lessonsDone: 2, next: null, number: 1 },
      },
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
    const { callKey, chapters, goal } = await studiedUnit({ plus: true, units: 3 });
    const asked = pick(chapters, 2);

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
    const { callKey, goal } = await studiedUnit({ plus: true, units: 1 });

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
    const { callKey, goal, user } = await studiedUnit({ plus: true, units: 1 });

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
