import "server-only";
import { type StudySessionBlock, and, prisma } from "@zoonk/db";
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

  const answers = await prisma.orm.public.Attempt.where((row) =>
    and(
      row.itemId.in(getBlockItemIds(payload)),
      row.studySessionId.eq(block.sessionId),
      row.userId.eq(userId),
    ),
  )
    .orderBy([(row) => row.answeredAt.asc(), (row) => row.id.asc()])
    .select("isCorrect", "itemId", "skillId")
    .all();

  const latest = new Map(answers.map((answer) => [answer.itemId, answer]));
  const skillIds = getMissedSkills([...latest.values()]);

  if (skillIds.length === 0) {
    return [];
  }

  return prisma.orm.public.Lesson.where(startableLessonWhere(userId))
    .where((row) => row.skills.some((entry) => entry.skillId.in(skillIds)))
    .orderBy((row) => row.id.asc())
    .limit(REINFORCEMENT_LESSONS)
    .select("id")
    .all();
}

export async function loadResultReinforcement({
  result,
  userId,
}: {
  result: CheckpointResult | null;
  userId: string;
}) {
  const { studySessionBlockId, studySessionId } = result ?? {};

  if (!result || result.passed || !studySessionBlockId || !studySessionId) {
    return [];
  }

  const block = await prisma.orm.public.StudySessionBlock.where({
    id: studySessionBlockId,
    sessionId: studySessionId,
  })
    .where((row) => row.session.some({ userId }))
    .first();

  return loadCheckpointReinforcement({ block, userId });
}
