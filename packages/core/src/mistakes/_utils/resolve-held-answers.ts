import "server-only";
import { type SpokenTakeWhereInput, prisma } from "@zoonk/db";
import { countHeldTakes } from "../../spoken-takes/_utils/count-held-takes";
import { type MistakePracticeFinishInput } from "../contract";

/**
 * The run's held takes count first, since the learner moved past them. Some answers count as
 * nothing: a take the learner disputed, and one counting dropped because another device fixed or
 * removed its mistake first, which leaves no attempt and no take, so a repeat finish knows it
 * too. `held` narrows which ones count, as the daily sweep counts only takes left for over an
 * hour.
 */
export async function resolveHeldAnswers({
  held = {},
  input,
  userId,
}: {
  held?: SpokenTakeWhereInput;
  input: MistakePracticeFinishInput;
  userId: string;
}): Promise<{ answerIds: string[]; uncountedIds: string[] }> {
  const named = input.answerIds.length > 0 ? [{ id: { in: input.answerIds } }] : [];
  const inBlock = input.blockId ? [{ practiceBlockId: input.blockId }] : [];

  await countHeldTakes({
    userId,
    where: { AND: [{ OR: [...named, ...inBlock], surface: "replay" }, held] },
  });

  if (input.answerIds.length === 0) {
    return { answerIds: [], uncountedIds: [] };
  }

  const [takes, attempts] = await Promise.all([
    prisma.spokenTake.findMany({
      select: { disputedAt: true, id: true },
      where: { id: { in: input.answerIds }, userId },
    }),
    prisma.attempt.findMany({
      select: { id: true },
      where: { id: { in: input.answerIds }, userId },
    }),
  ]);

  const found = new Set([...takes, ...attempts].map((row) => row.id));
  const disputedIds = takes.filter((take) => take.disputedAt).map((take) => take.id);
  const droppedIds = input.answerIds.filter((id) => !found.has(id));
  const uncountedIds = [...disputedIds, ...droppedIds];

  return { answerIds: input.answerIds.filter((id) => !uncountedIds.includes(id)), uncountedIds };
}
