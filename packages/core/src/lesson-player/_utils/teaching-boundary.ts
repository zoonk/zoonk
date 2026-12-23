import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { loadSkillSurvivors } from "../../learner/_utils/update-learner-skill";
import { type BlockPayload, readBlockPayload } from "../../sessions/block-payload";
import { type lockRunBlock } from "./lesson-study-block";

type RunBlock = NonNullable<Awaited<ReturnType<typeof lockRunBlock>>>;

/** A lesson served another way teaches only the stuck skill it was chosen for. */
function getTaughtSkillIds({
  payload,
  secondTakeSkillId,
  teachingSkillIds,
}: {
  payload: BlockPayload | null;
  secondTakeSkillId: string | null;
  teachingSkillIds: readonly string[];
}): readonly string[] {
  if (secondTakeSkillId) {
    return [secondTakeSkillId];
  }

  return payload?.returning === "anotherWay" ? payload.skillIds : teachingSkillIds;
}

/** Replays, second takes and lessons Today brings back move the evidence cutoff; another first finish sets only a missing one. */
export async function markTeachingBoundary({
  block,
  completedAt,
  isReview,
  secondTakeSkillId,
  teachingSkillIds,
  tx,
  userId,
}: {
  block: RunBlock | null;
  completedAt: Date;
  isReview: boolean;
  secondTakeSkillId: string | null;
  teachingSkillIds: readonly string[];
  tx: TransactionClient;
  userId: string;
}) {
  const payload = block ? readBlockPayload(block) : null;
  const refresh = isReview || Boolean(payload?.returning);
  const skillIds = getTaughtSkillIds({ payload, secondTakeSkillId, teachingSkillIds });

  if (skillIds.length === 0) {
    return;
  }

  const survivor = await loadSkillSurvivors(skillIds, tx);
  const skills = [...new Set(skillIds.map((skillId) => survivor(skillId)))];

  await tx.learnerSkill.createMany({
    data: skills.map((skillId) => ({ helpedAt: completedAt, skillId, userId })),
    skipDuplicates: true,
  });

  await tx.learnerSkill.updateMany({
    data: { helpedAt: completedAt },
    where: {
      OR: [{ helpedAt: null }, ...(refresh ? [{ helpedAt: { lt: completedAt } }] : [])],
      skillId: { in: skills },
      userId,
    },
  });
}
