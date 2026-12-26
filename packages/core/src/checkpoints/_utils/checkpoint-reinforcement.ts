import "server-only";
import { type StudySessionBlock, asc, db } from "@zoonk/db";
import { startableLessonWhere } from "../../lesson-player/_utils/lesson-rows";
import { getBlockItemIds, readBlockPayload } from "../../sessions/block-payload";
import { REINFORCEMENT_LESSONS, getMissedSkills } from "../checkpoint-rules";
import { type CheckpointResult } from "./checkpoint-results";

export async function loadCheckpointReinforcement({
  block,
  userId,
}: {
  block: StudySessionBlock;
  userId: string;
}) {
  const payload = readBlockPayload(block);

  if (
    block.kind !== "checkpoint" ||
    !payload.checkpoint?.passMark ||
    payload.checkpoint.kind === "weekly"
  ) {
    return [];
  }

  const answers = await db.query.attempts.findMany({
    columns: { isCorrect: true, itemId: true, skillId: true },
    orderBy: (row) => [asc(row.answeredAt), asc(row.id)],
    where: { itemId: { in: getBlockItemIds(payload) }, studySessionId: block.sessionId, userId },
  });

  const latest = new Map(answers.map((answer) => [answer.itemId, answer]));
  const skillIds = getMissedSkills([...latest.values()]);

  if (skillIds.length === 0) {
    return [];
  }

  return db.query.lessons.findMany({
    columns: { id: true },
    limit: REINFORCEMENT_LESSONS,
    orderBy: { id: "asc" },
    where: {
      ...startableLessonWhere(userId),
      skills: { skillId: { in: [...skillIds] } },
      stage: { isNull: true },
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

  const block = await db.query.studySessionBlocks.findFirst({
    where: {
      id: result.studySessionBlockId,
      session: { userId },
      sessionId: result.studySessionId,
    },
  });

  return block ? loadCheckpointReinforcement({ block, userId }) : [];
}
