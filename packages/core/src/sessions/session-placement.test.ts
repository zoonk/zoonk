import { prisma } from "@zoonk/db";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { pickItemInBlock } from "../_test-utils/shown-choice";
import { learnerGoalFixture } from "../learner/_test-utils/learner-goal";
import { lowGuessTapItems } from "../learner/_test-utils/placement-tap-items";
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
