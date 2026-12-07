import "server-only";
import { prisma } from "@zoonk/db";
import { io } from "next/cache";
import { type MockConditions, mockConditionsSchema } from "../mock-contract";
import { hasStoredTimeRunOutAway } from "./owned-mock";

/** A question the sitting asks, or the speaking paper bound to its speaking part. */
export type RunningMockMatch = { itemId: string } | { speakingSectionId: string };

function holds({ conditions, match }: { conditions: MockConditions; match: RunningMockMatch }) {
  return conditions.sections.some((section) =>
    "itemId" in match
      ? section.itemIds.includes(match.itemId)
      : section.speakingSectionId === match.speakingSectionId,
  );
}

/**
 * Internal: `userId` comes from an authenticated core boundary. The id the mock's routes take (a
 * scheduled sitting's block, an anytime sitting's own id) of the learner's sitting still running
 * that holds the match; null when none does. A sitting left to run out isn't running.
 */
export async function findRunningMockId({
  match,
  userId,
}: {
  match: RunningMockMatch;
  userId: string;
}): Promise<string | null> {
  const mocks = await prisma.mockExam.findMany({
    select: {
      answers: { select: { answer: true } },
      blockId: true,
      conditions: true,
      id: true,
      sectionIndex: true,
      sectionStartedAt: true,
      status: true,
    },
    where: { status: "active", userId },
  });

  await io();
  const now = Date.now();

  const running = mocks.find((mock) => {
    const conditions = mockConditionsSchema.safeParse(mock.conditions).data;

    return (
      conditions !== undefined &&
      !hasStoredTimeRunOutAway({ mock, now }) &&
      holds({ conditions, match })
    );
  });

  return running ? (running.blockId ?? running.id) : null;
}
