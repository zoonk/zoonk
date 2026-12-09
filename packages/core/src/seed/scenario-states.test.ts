import { prisma } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { libraryIds } from "../../../db/src/prisma/seed/library/library-ids";
import { mockSession } from "../_test-utils/mock-session";
import { getMock } from "../exams/mocks/get-mock";
import { readGoalConnections } from "../plans/goal-connections";
import { getGoalNext } from "../sets/get-goal-next";
import { startStop } from "../sets/start-stop";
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

    const item = await prisma.planItem.findFirstOrThrow({
      include: { lesson: true },
      where: { lesson: { ownerId: userId }, plan: { goalId } },
    });

    expect(opening).toStrictEqual({ id: item.lessonId, kind: "lesson-writing" });

    expect(item.lesson).toMatchObject({
      contentRunId: null,
      contentStatus: "pending",
      visibility: "private",
    });

    await expect(
      prisma.goal.findUniqueOrThrow({ include: { warmUp: true }, where: { id: goalId } }),
    ).resolves.toMatchObject({
      warmUp: {
        cards: [expect.any(Object), expect.any(Object), expect.any(Object)],
        status: "ready",
      },
    });

    await finishSeededLessonWriting(item.lessonId ?? "");

    const [written, source] = await Promise.all([
      prisma.lesson.findUniqueOrThrow({
        include: { _count: { select: { steps: true } } },
        where: { id: item.lessonId ?? "" },
      }),
      prisma.lesson.findFirstOrThrow({
        include: { _count: { select: { steps: { where: { retiredAt: null, staged: false } } } } },
        where: { normalizedTitle: item.lesson?.normalizedTitle, ownerId: null },
      }),
    ]);

    expect(written).toMatchObject({ contentRunId: null, contentStatus: "completed" });
    expect(written._count.steps).toBe(source._count.steps);
    expect(written._count.steps).toBeGreaterThan(0);
  });

  it("sits Ana's mock with its timer running, leaving the questions other mocks draw as they were", async () => {
    const examBlueprintId = libraryIds.blueprint("enem", "pt");
    const drawable = { examBlueprintId, mockOnly: true, retiredAt: null };
    const before = await prisma.item.count({ where: drawable });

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

    await expect(prisma.item.count({ where: drawable })).resolves.toBe(before);
  });

  it.each(["reveal", "placement"] as const)(
    "puts a goal at its %s before any study, so its first set comes next with no Review",
    async (state) => {
      const { goalId, userId } = await seedPathPersonaCopy({
        copyKey: crypto.randomUUID().slice(0, 8),
        email: `${state}-${crypto.randomUUID()}@zoonk.test`,
        persona: "stocks",
        state,
      });

      mockSession(userId);

      const next = await readSet(goalId);

      expect(next.review).toBeNull();
      expect(next.set.stops.every((stop) => stop.kind === "lesson")).toBe(true);
      expect(next.set.stops.map((stop) => stop.status)).toStrictEqual(["todo", "todo", "todo"]);

      await expect(prisma.goal.findUniqueOrThrow({ where: { id: goalId } })).resolves.toMatchObject(
        { planRevealedAt: null },
      );

      await expect(
        prisma.goalSet.count({ where: { finishedAt: { not: null }, goalId } }),
      ).resolves.toBe(0);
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

    const goal = await prisma.goal.findUniqueOrThrow({
      include: { plan: true },
      where: { id: goalId },
    });

    expect(goal).toMatchObject({
      details: expect.objectContaining({ breadth: "bounded" }),
      plan: { connectionsCheckedAt: expect.any(Date) },
      title: "Viver de dividendos",
    });

    expect(readGoalConnections(goal.plan?.graph).size).toBeGreaterThan(0);
  });
});

async function readSet(goalId: string) {
  const result = await getGoalNext({ goalId });
  const next = result.status === "ready" ? result.next : null;

  if (next?.status !== "set") {
    throw new Error(`Expected a set, got ${JSON.stringify(next)}`);
  }

  return next;
}

describe("a persona's copy on a path in a named scenario state", () => {
  it("leaves a lesson nobody has written as the next stop of the learner's set", async () => {
    const { goalId, opening, userId } = await seedPathPersonaCopy({
      copyKey: crypto.randomUUID().slice(0, 8),
      email: `path-lesson-${crypto.randomUUID()}@zoonk.test`,
      persona: "stocks",
      state: "lesson-writing",
    });

    mockSession(userId);

    const next = await readSet(goalId);
    const stop = next.set.stops.find((candidate) => candidate.key === next.nextKey);

    expect(opening).toStrictEqual({ id: stop?.lessonId, kind: "lesson-writing" });
    expect(stop).toMatchObject({ kind: "lesson", status: "todo" });

    await expect(
      startStop({ goalId, setId: next.set.id, stopKey: next.nextKey ?? "", timeZone: "UTC" }),
    ).resolves.toStrictEqual({
      status: "writingNeeded",
      writing: { kind: "lesson", lessonId: opening?.id },
    });
  });

  it("sits Ana's mock with its timer running, leaving the questions other mocks draw as they were", async () => {
    const examBlueprintId = libraryIds.blueprint("enem", "pt");
    const drawable = { examBlueprintId, mockOnly: true, retiredAt: null };
    const before = await prisma.item.count({ where: drawable });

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

    const next = await readSet(goalId);

    expect(next.set).toMatchObject({ kind: "mock" });
    expect(next.set.stops).toMatchObject([{ blockId: opening?.id, status: "active" }]);

    await expect(prisma.item.count({ where: drawable })).resolves.toBe(before);
  });
});
