import { and, countRows, prisma } from "@zoonk/db";
import { assert, describe, expect, it } from "vitest";
import { libraryIds } from "../../../db/src/prisma/seed/library/library-ids";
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

    const item = await prisma.orm.public.PlanItem.where((row) =>
      and(
        row.lesson.some((lesson) => lesson.ownerId.eq(userId)),
        row.plan.some((plan) => plan.goalId.eq(goalId)),
      ),
    )
      .include("lesson")
      .firstOrThrow();

    expect(opening).toStrictEqual({ id: item.lessonId, kind: "lesson-writing" });

    expect(item.lesson).toMatchObject({
      contentRunId: null,
      contentStatus: "pending",
      visibility: "private",
    });

    assert(item.lesson);
    await finishSeededLessonWriting(item.lessonId ?? "");

    const [written, source] = await Promise.all([
      prisma.orm.public.Lesson.where({ id: item.lessonId ?? "" })
        .include("steps", (steps) => steps.count())
        .firstOrThrow(),
      prisma.orm.public.Lesson.where({
        normalizedTitle: item.lesson.normalizedTitle,
        ownerId: null,
      })
        .include("steps", (steps) => steps.where({ retiredAt: null, staged: false }).count())
        .firstOrThrow(),
    ]);

    expect(written).toMatchObject({ contentRunId: null, contentStatus: "completed" });
    expect(written.steps).toBe(source.steps);
    expect(written.steps).toBeGreaterThan(0);
  });

  it("sits Ana's mock with its timer running, leaving the questions other mocks draw as they were", async () => {
    const examBlueprintId = libraryIds.blueprint("enem", "pt");
    const drawable = { examBlueprintId, mockOnly: true, retiredAt: null };
    const before = await countRows(prisma.orm.public.Item.where(drawable));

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

    await expect(countRows(prisma.orm.public.Item.where(drawable))).resolves.toBe(before);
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
        prisma.orm.public.Goal.where({ id: goalId }).firstOrThrow(),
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

    const goal = await prisma.orm.public.Goal.where({ id: goalId }).include("plan").firstOrThrow();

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
    const drawable = { examBlueprintId, mockOnly: true, retiredAt: null };
    const before = await countRows(prisma.orm.public.Item.where(drawable));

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

    await expect(countRows(prisma.orm.public.Item.where(drawable))).resolves.toBe(before);
  });
});
