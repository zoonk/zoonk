import "server-only";
import { type SpokenTakeWhereInput, prisma } from "@zoonk/db";
import { countHeldTakes } from "../../spoken-takes/_utils/count-held-takes";
import { type MistakePracticeFinishInput } from "../contract";

/**
 * The run's held takes count first, since the learner moved past them; a take the learner
 * disputed is no answer at all. `held` narrows which ones count, as the daily sweep counts only
 * takes left for over an hour.
 */
export async function resolveHeldAnswers({
  held = {},
  input,
  userId,
}: {
  held?: SpokenTakeWhereInput;
  input: MistakePracticeFinishInput;
  userId: string;
}): Promise<{ answerIds: string[]; disputedIds: string[] }> {
  const named = input.answerIds.length > 0 ? [{ id: { in: input.answerIds } }] : [];
  const inBlock = input.blockId ? [{ practiceBlockId: input.blockId }] : [];

  await countHeldTakes({
    userId,
    where: { AND: [{ OR: [...named, ...inBlock], surface: "replay" }, held] },
  });

  const disputed =
    input.answerIds.length > 0
      ? await prisma.spokenTake.findMany({
          select: { id: true },
          where: { disputedAt: { not: null }, id: { in: input.answerIds }, userId },
        })
      : [];

  const disputedIds = disputed.map((take) => take.id);

  return { answerIds: input.answerIds.filter((id) => !disputedIds.includes(id)), disputedIds };
}
