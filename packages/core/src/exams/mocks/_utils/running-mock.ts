import "server-only";
import { type Filter, or, prisma } from "@zoonk/db";
import { cacheTag, io } from "next/cache";
import { getLearnerModelCacheTag } from "../../../cache/tags";
import { getRequestInstant } from "../../../learner/facts/request-instant";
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
 * plan's sitting's block, an anytime sitting's own id) of the learner's sitting still running
 * that holds the match; null when none does. A sitting left to run out isn't running.
 */
export async function findRunningMockId({
  match,
  userId,
}: {
  match: RunningMockMatch;
  userId: string;
}): Promise<string | null> {
  await io();
  const mocks = await runningMocks(userId, Date.now());
  const running = mocks.find(({ conditions }) => holds({ conditions, match }));
  return running ? (running.blockId ?? running.id) : null;
}

async function runningMocks(userId: string, now: number) {
  const mocks = await prisma.orm.public.MockExam.where({ status: "active", userId })
    .select("blockId", "conditions", "id", "sectionIndex", "sectionStartedAt", "status")
    .include("answers", (answers) => answers.select("answer"))
    .all();

  return mocks.flatMap((mock) => {
    const conditions = mockConditionsSchema.safeParse(mock.conditions).data;

    return conditions && !hasStoredTimeRunOutAway({ mock, now })
      ? [{ blockId: mock.blockId, conditions, id: mock.id }]
      : [];
  });
}

async function readRunningSectionIds(userId: string): Promise<string[]> {
  "use cache: private";
  cacheTag(getLearnerModelCacheTag(userId));
  const now = await getRequestInstant();
  const mocks = await runningMocks(userId, now.getTime());

  return mocks.flatMap(({ conditions }) =>
    conditions.sections.flatMap((section) => section.speakingSectionId ?? []),
  );
}

export async function outsideRunningMock(userId: string): Promise<Filter<"LanguageConversation">> {
  const sections = await readRunningSectionIds(userId);
  return (call) => or(call.sectionId.isNull(), call.sectionId.notIn(sections));
}
