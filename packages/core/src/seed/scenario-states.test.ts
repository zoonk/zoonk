import { type Filter, db, foundRow, matching, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { libraryIds } from "../../../db/src/seed/library/library-ids";
import { mockSession } from "../_test-utils/mock-session";
import { getMock } from "../exams/mocks/get-mock";
import { readGoalConnections } from "../plans/goal-connections";
import { readNext } from "../stops/_test-utils/play-stop";
import { startStop } from "../stops/start-stop";
import { finishSeededLessonWriting } from "./finish-seeded-lesson-writing";
import { seedPathPersonaCopy } from "./seed";

describe("a persona's copy in a named scenario state", () => {
  it("puts a private lesson with nothing written yet in the learner's plan, for a real writing run to start", async () => {
    const { goalId, opening, userId } = await seedPathPersonaCopy({
      copyKey: crypto.randomUUID(),
      email: `lesson-${crypto.randomUUID()}@zoonk.test`,
      persona: "stocks",
      state: "lesson-writing",
    });

    const item = foundRow(
      await db.query.planItems.findFirst({
        where: { lesson: { ownerId: userId }, plan: { goalId } },
        with: { lesson: true },
      }),
    );

    expect(opening).toStrictEqual({ id: item.lessonId, kind: "lesson-writing" });

    expect(item.lesson).toMatchObject({
      contentRunId: null,
      contentStatus: "pending",
      visibility: "private",
    });

    await finishSeededLessonWriting(item.lessonId ?? "");

    const [written, source] = await Promise.all([
      db.query.lessons
        .findFirst({
          where: { id: item.lessonId ?? "" },
          with: { steps: { columns: { id: true } } },
        })
        .then(foundRow),
      db.query.lessons
        .findFirst({
          where: {
            normalizedTitle: foundRow(item.lesson).normalizedTitle,
            ownerId: { isNull: true },
          },
          with: {
            steps: { columns: { id: true }, where: { retiredAt: { isNull: true }, staged: false } },
          },
        })
        .then(foundRow),
    ]);

    expect(written).toMatchObject({ contentRunId: null, contentStatus: "completed" });
    expect(written.steps).toHaveLength(source.steps.length);
    expect(written.steps.length).toBeGreaterThan(0);
  });

  it("sits Ana's mock with its timer running, leaving the questions other mocks draw as they were", async () => {
    const examBlueprintId = libraryIds.blueprint("enem", "pt");

    const drawable = {
      examBlueprintId,
      mockOnly: true,
      retiredAt: { isNull: true },
    } satisfies Filter<"items">;

    const before = await db.$count(tables.items, matching.items(drawable));

    const { opening, userId } = await seedPathPersonaCopy({
      copyKey: crypto.randomUUID().slice(0, 8),
      email: `mock-${crypto.randomUUID()}@zoonk.test`,
      persona: "exam",
      state: "mock-in-progress",
    });

    mockSession(userId);
    const sitting = await getMock(opening?.id ?? "");

    expect(sitting).toMatchObject({
      mock: {
        current: { questions: expect.arrayContaining([expect.anything()]) },
        status: "running",
      },
      status: "ready",
    });

    const deadline = sitting.status === "ready" ? sitting.mock.current?.deadline : undefined;

    expect(new Date(deadline ?? 0).getTime()).toBeGreaterThan(Date.now());

    await expect(db.$count(tables.items, matching.items(drawable))).resolves.toBe(before);
  });

  it.each(["reveal", "placement"] as const)(
    "puts a goal at its %s before any study, so its first block comes next with no Review",
    async (state) => {
      const { goalId, userId } = await seedPathPersonaCopy({
        copyKey: crypto.randomUUID().slice(0, 8),
        email: `${state}-${crypto.randomUUID()}@zoonk.test`,
        persona: "stocks",
        state,
      });

      mockSession(userId);

      const next = await readNext(goalId);

      expect(next).toMatchObject({ review: null, stage: { lessonsDone: 0, number: 1 } });
      expect(next.block.stops.every((stop) => stop.status === "todo")).toBe(true);

      await expect(
        db.query.goals.findFirst({ where: { id: goalId } }).then(foundRow),
      ).resolves.toMatchObject({ planRevealedAt: null });
    },
  );

  it("asks one narrow question, its lessons saying what they settle in it", async () => {
    const { goalId, userId } = await seedPathPersonaCopy({
      copyKey: crypto.randomUUID().slice(0, 8),
      email: `narrow-${crypto.randomUUID()}@zoonk.test`,
      persona: "stocks",
      state: "narrow-goal",
    });

    mockSession(userId);

    const goal = foundRow(
      await db.query.goals.findFirst({ where: { id: goalId }, with: { plan: true } }),
    );

    expect(goal).toMatchObject({
      details: expect.objectContaining({ breadth: "bounded" }),
      plan: { connectionsCheckedAt: expect.any(Date) },
      title: "Viver de dividendos",
    });

    expect(readGoalConnections(goal.plan?.graph).size).toBeGreaterThan(0);
  });
});

describe("a persona's copy on a path in a named scenario state", () => {
  it("leaves a lesson nobody has written as the learner's next stop", async () => {
    const { goalId, opening, userId } = await seedPathPersonaCopy({
      copyKey: crypto.randomUUID().slice(0, 8),
      email: `path-lesson-${crypto.randomUUID()}@zoonk.test`,
      persona: "stocks",
      state: "lesson-writing",
    });

    mockSession(userId);

    const next = await readNext(goalId);
    const stop = next.block.stops.find((candidate) => candidate.key === next.nextKey);

    expect(opening).toStrictEqual({ id: stop?.lessonId, kind: "lesson-writing" });
    expect(stop).toMatchObject({ kind: "lesson", status: "todo" });

    await expect(
      startStop({ goalId, stopKey: next.nextKey ?? "", timeZone: "UTC" }),
    ).resolves.toStrictEqual({
      status: "writingNeeded",
      writing: { kind: "lesson", lessonId: opening?.id },
    });
  });

  it("sits Ana's mock with its timer running, leaving the questions other mocks draw as they were", async () => {
    const examBlueprintId = libraryIds.blueprint("enem", "pt");

    const drawable = {
      examBlueprintId,
      mockOnly: true,
      retiredAt: { isNull: true },
    } satisfies Filter<"items">;

    const before = await db.$count(tables.items, matching.items(drawable));

    const { goalId, opening, userId } = await seedPathPersonaCopy({
      copyKey: crypto.randomUUID().slice(0, 8),
      email: `path-mock-${crypto.randomUUID()}@zoonk.test`,
      persona: "exam",
      state: "mock-in-progress",
    });

    mockSession(userId);

    await expect(getMock(opening?.id ?? "")).resolves.toMatchObject({
      mock: {
        current: { questions: expect.arrayContaining([expect.anything()]) },
        status: "running",
      },
      status: "ready",
    });

    const next = await readNext(goalId);

    expect(next.block.stops).toMatchObject([
      { blockId: opening?.id, kind: "mock", status: "active" },
    ]);

    await expect(db.$count(tables.items, matching.items(drawable))).resolves.toBe(before);
  });
});
