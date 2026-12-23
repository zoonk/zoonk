import "server-only";
import { type StudySessionBlock, prisma } from "@zoonk/db";
import { startableLessonWhere } from "../../lesson-player/_utils/lesson-rows";
import { getBlockItemIds, readBlockPayload } from "../../sessions/block-payload";
import { REINFORCEMENT_LESSONS, getMissedSkills } from "../checkpoint-rules";
import { type CheckpointResult } from "./checkpoint-results";

export async function loadCheckpointReinforcement({
  block,
  userId,
}: {
  block: StudySessionBlock | null;
  userId: string;
}) {
  const payload = block ? readBlockPayload(block) : null;

  if (
    !block ||
    block.kind !== "checkpoint" ||
    !payload?.checkpoint?.passMark ||
    payload.checkpoint.kind === "weekly"
  ) {
    return [];
  }

  const answers = await prisma.attempt.findMany({
    orderBy: [{ answeredAt: "asc" }, { id: "asc" }],
    select: { isCorrect: true, itemId: true, skillId: true },
    where: { itemId: { in: getBlockItemIds(payload) }, studySessionId: block.sessionId, userId },
  });

  const latest = new Map(answers.map((answer) => [answer.itemId, answer]));
  const skillIds = getMissedSkills([...latest.values()]);

  if (skillIds.length === 0) {
    return [];
  }

  return prisma.lesson.findMany({
    orderBy: { id: "asc" },
    select: { id: true },
    take: REINFORCEMENT_LESSONS,
    where: {
      ...startableLessonWhere(userId),
      skills: { some: { skillId: { in: skillIds } } },
      stage: null,
    },
  });
}

export async function loadResultReinforcement({
  result,
  userId,
}: {
  result: CheckpointResult | null;
  userId: string;
}) {
  if (!result || result.passed || !result.studySessionBlockId || !result.studySessionId) {
    return [];
  }

  const block = await prisma.studySessionBlock.findFirst({
    where: {
      id: result.studySessionBlockId,
      session: { userId },
      sessionId: result.studySessionId,
    },
  });

  return loadCheckpointReinforcement({ block, userId });
}
