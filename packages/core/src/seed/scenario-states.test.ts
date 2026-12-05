import { prisma } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { libraryIds } from "../../../db/src/prisma/seed/library/library-ids";
import { mockSession } from "../_test-utils/mock-session";
import { getMock } from "../exams/mocks/get-mock";
import { getLanguageConversation } from "../language/conversations/get-language-conversation";
import { getOnboarding } from "../view-models/onboarding/get-onboarding";
import { getTodayView } from "../view-models/today/get-today-view";
import { finishSeededLessonWriting } from "./finish-seeded-lesson-writing";
import { SEEDED_MOCK_RUN_ID } from "./persona-run-id";
import { seedPersonaCopy } from "./seed";

describe("a persona's copy in a named scenario state", () => {
  it("puts a private lesson with nothing written yet in the learner's plan, for a real writing run to start", async () => {
    const { goalId, opening, userId } = await seedPersonaCopy({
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

    const { goalId, opening, userId } = await seedPersonaCopy({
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

    await expect(getTodayView({ goalId })).resolves.toMatchObject({
      today: { session: { state: "underway" } },
    });

    await expect(prisma.item.count({ where: drawable })).resolves.toBe(before);
  });
});
