import { prisma } from "@zoonk/db";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { choiceItemContent, itemFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { pickItemInBlock } from "../_test-utils/shown-choice";
import { learnerGoalFixture } from "../learner/_test-utils/learner-goal";
import { lowGuessTapItems } from "../learner/_test-utils/placement-tap-items";
import { finishChallengesFixture } from "../plans/_test-utils/finish-challenges";
import { planLibraryFixture, unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { loadPlanChangeView } from "../plans/_utils/owned-plan";
import { createGoalPlan } from "../plans/create-goal-plan";
import { getRequestProgressDateContext } from "../progress/get-request-date-context";
import { getTodayStudySession } from "./_test-utils/open-today";
import { answerStudyQuestion } from "./answer-study-question";
import { readBlockPayload } from "./block-payload";
import { finishStudyBlock } from "./finish-study-block";
import { getStudySessionSummary } from "./get-study-session-summary";
import { startStudyBlock } from "./start-study-block";

const TIME_ZONE = "UTC";

async function seedLowGuessEvidence({ skillId, userId }: { skillId: string; userId: string }) {
  const items = await lowGuessTapItems(skillId);

  await Promise.all(
    items.map(({ answer, item }) =>
      attemptFixture({
        answer,
        answeredAt: new Date(Date.now() - MS_PER_DAY),
        isPlacement: true,
        itemId: item.id,
        skillId,
        userId,
      }),
    ),
  );
}

async function setup({
  confirming = false,
  details = {},
}: { confirming?: boolean; details?: object } = {}) {
  const user = await userFixture();

  const fixture = await learnerGoalFixture({
    challengesDone: true,
    itemsPerSkill: confirming ? 1 : 2,
    phases: [1],
    userId: user.id,
  });

  const [first, second] = fixture.items;

  await Promise.all([
    prisma.goal.update({
      data: { createdAt: new Date(Date.now() - MS_PER_DAY), details, timezone: TIME_ZONE },
      where: { id: fixture.goal.id },
    }),
    confirming
      ? seedLowGuessEvidence({ skillId: first?.skillId ?? "", userId: user.id })
      : attemptFixture({
          answer: { selectedIndex: 0 },
          isCorrect: true,
          itemId: first?.id ?? null,
          skillId: first?.skillId ?? null,
          userId: user.id,
        }),
  ]);

  mockSession(user.id);
  return { ...fixture, placementItemId: (confirming ? first?.id : second?.id) ?? "", user };
}

async function openPlacementBlock(goalId: string) {
  const today = await getTodayStudySession({ goalId, timeZone: TIME_ZONE });
  const session = today.status === "ready" ? today.session : null;
  const review = session?.blocks.find((block) => block.kind === "review");

  if (!session || !review) {
    throw new Error("Expected a review block with placement questions");
  }

  await startStudyBlock({ blockId: review.id, input: {}, sessionId: session.id });
  return { blockId: review.id, sessionId: session.id };
}

async function plannedSetup({ confirming = false }: { confirming?: boolean } = {}) {
  const user = await userFixture();
  const library = await planLibraryFixture({ skills: [{ lessons: 2 }, { lessons: 2 }] });
  const skillId = library.skills[0]?.id ?? "";

  const { goal, plan } = await unplannedGoalFixture({
    createdAt: new Date(Date.now() - MS_PER_DAY),
    timezone: TIME_ZONE,
    userId: user.id,
  });

  await createGoalPlan({ goalId: goal.id, graph: library.graph });
  await finishChallengesFixture(plan.id);

  const [answered, asked] = await Promise.all([
    itemFixture({ content: choiceItemContent(), skillId }),
    itemFixture({ content: choiceItemContent(), skillId }),
  ]);

  if (confirming) {
    await seedLowGuessEvidence({ skillId, userId: user.id });
  } else {
    await attemptFixture({
      answeredAt: new Date(Date.now() - MS_PER_DAY),
      isCorrect: true,
      isPlacement: true,
      itemId: answered.id,
      skillId,
      userId: user.id,
    });
  }

  mockSession(user.id);

  return {
    goal,
    placementItemId: confirming ? ([answered.id, asked.id].toSorted()[0] ?? "") : asked.id,
    plan,
    skillId,
  };
}

function mockClock() {
  vi.useFakeTimers({ toFake: ["Date"] });
  const now = new Date();

  vi.mocked(getRequestProgressDateContext).mockResolvedValue({
    currentDate: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())),
    currentInstant: now,
    timeZone: TIME_ZONE,
  });
}

describe("placement in the first week's sessions", () => {
  beforeEach(() => {
    mockClock();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("splits a review's time between its capsules and placement without adding a second", async () => {
    const { goal, items, placementItemId } = await setup();
    const { blockId, sessionId } = await openPlacementBlock(goal.id);
    const capsuleItem = items[0];
    const block = await prisma.studySessionBlock.findUniqueOrThrow({ where: { id: blockId } });

    await prisma.studySessionBlock.update({
      data: {
        payload: {
          ...readBlockPayload(block),
          capsules: [
            {
              format: "rapidFire",
              itemIds: [capsuleItem?.id ?? ""],
              key: `skill:${capsuleItem?.skillId}`,
              lessonId: null,
              skillIds: [capsuleItem?.skillId ?? ""],
              title: "Skill 1",
            },
          ],
        },
      },
      where: { id: blockId },
    });

    const placement = await answerStudyQuestion({
      blockId,
      input: {
        answer: { dontKnow: true },
        durationMs: 3000,
        itemId: placementItemId,
        timeZone: TIME_ZONE,
      },
      sessionId,
    });

    const capsule = await answerStudyQuestion({
      blockId,
      input: {
        answer: await pickItemInBlock({ blockId, itemId: capsuleItem?.id ?? "" }),
        durationMs: 3000,
        itemId: capsuleItem?.id ?? "",
        timeZone: TIME_ZONE,
      },
      sessionId,
    });

    expect([placement.status, capsule.status]).toStrictEqual(["ready", "ready"]);

    vi.setSystemTime(Date.now() + 119_000);
    await finishStudyBlock({ blockId, input: {}, sessionId });

    await expect(getStudySessionSummary({ input: {}, sessionId })).resolves.toMatchObject({
      status: "ready",
      summary: { minutes: 1 },
    });
  });

  it("skips the topic when the right quick check completes its evidence", async () => {
    const { goal, placementItemId, planItems, user } = await setup({ confirming: true });
    const { blockId, sessionId } = await openPlacementBlock(goal.id);

    const result = await answerStudyQuestion({
      blockId,
      input: {
        answer: await pickItemInBlock({ blockId, itemId: placementItemId }),
        durationMs: 3000,
        itemId: placementItemId,
        timeZone: TIME_ZONE,
      },
      sessionId,
    });

    expect(result).toMatchObject({ feedback: { isCorrect: true }, status: "ready" });

    await expect(
      prisma.planItem.findUniqueOrThrow({ where: { id: planItems[0]?.id } }),
    ).resolves.toMatchObject({ status: "testedOut" });

    await expect(
      prisma.learnerSkill.findFirst({ where: { reps: { gt: 0 }, userId: user.id } }),
    ).resolves.not.toBeNull();
  });

  it("keeps the rest of the day as shown when a placement answer in it skips lessons", async () => {
    const { goal, placementItemId, plan, skillId } = await plannedSetup({ confirming: true });
    const { blockId, sessionId } = await openPlacementBlock(goal.id);

    const blocks = () =>
      prisma.studySessionBlock.findMany({ orderBy: { position: "asc" }, where: { sessionId } });

    const shown = await blocks();

    await answerStudyQuestion({
      blockId,
      input: {
        answer: await pickItemInBlock({ blockId, itemId: placementItemId }),
        durationMs: 3000,
        itemId: placementItemId,
        timeZone: TIME_ZONE,
      },
      sessionId,
    });

    const [after, skipped] = await Promise.all([
      blocks(),
      prisma.planItem.findMany({ where: { planId: plan.id, skillId, status: "testedOut" } }),
    ]);

    const skippedLessons = new Set(skipped.flatMap((item) => item.lessonId ?? []));

    expect(skippedLessons.size).toBeGreaterThan(0);
    expect(after.map((block) => block.id)).toStrictEqual(shown.map((block) => block.id));

    expect(
      after
        .filter((block) => block.lessonId && skippedLessons.has(block.lessonId))
        .map((block) => block.status),
    ).toStrictEqual(
      shown
        .filter((block) => block.lessonId && skippedLessons.has(block.lessonId))
        .map((block) => block.status),
    );

    const change = await prisma.planChange.findFirstOrThrow({
      where: { kind: "testedOut", plan: { goalId: goal.id } },
    });

    await expect(loadPlanChangeView(change.id)).resolves.toMatchObject({ canUndo: true });
  });

  it("never saves a wrong placement answer as a mistake", async () => {
    const { goal, placementItemId, user } = await setup();
    const { blockId, sessionId } = await openPlacementBlock(goal.id);

    const result = await answerStudyQuestion({
      blockId,
      input: {
        answer: { dontKnow: true },
        durationMs: 3000,
        itemId: placementItemId,
        timeZone: TIME_ZONE,
      },
      sessionId,
    });

    expect(result).toMatchObject({
      feedback: { isCorrect: false, savedToNotebook: false },
      status: "ready",
    });

    await expect(prisma.mistake.count({ where: { userId: user.id } })).resolves.toBe(0);
  });
});
