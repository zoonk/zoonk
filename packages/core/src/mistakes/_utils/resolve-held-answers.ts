import "server-only";
import { type Filter, db } from "@zoonk/db";
import { countHeldTakes } from "../../spoken-takes/_utils/count-held-takes";
import { type MistakePracticeFinishInput } from "../contract";

/**
 * The run's held takes count first, since the learner moved past them. Some answers count as
 * nothing: a take the learner disputed, and one counting dropped because another device fixed its
 * mistake first. A dropped take leaves no attempt and no take with its id, for anyone, so a
 * repeat finish knows it too, while another learner's answer still exists and is refused. `held`
 * narrows which ones count, as the daily sweep counts only takes left for over an hour.
 */
export async function resolveHeldAnswers({
  held = {},
  heldScope,
  input,
  sweep = false,
  userId,
}: {
  held?: Filter<"spokenTakes">;
  heldScope?: "named" | "none";
  input: MistakePracticeFinishInput;
  sweep?: boolean;
  userId: string;
}): Promise<{ answerIds: string[]; uncountedIds: string[] }> {
  const named = input.answerIds.length > 0 ? [{ id: { in: input.answerIds } }] : [];

  const inBlock =
    input.blockId && heldScope !== "named" ? [{ practiceBlockId: input.blockId }] : [];

  const own = [...named, ...inBlock];

  if (heldScope !== "none" && own.length > 0) {
    await countHeldTakes({
      keepReplayForSettlement: sweep,
      platform: sweep ? null : undefined,
      userId,
      where: { AND: [{ OR: own, surface: "replay" }, held] },
    });
  }

  if (input.answerIds.length === 0) {
    return { answerIds: [], uncountedIds: [] };
  }

  const [takes, attempts] = await Promise.all([
    db.query.spokenTakes.findMany({
      columns: { disputedAt: true, id: true, userId: true },
      where: { id: { in: [...input.answerIds] } },
    }),
    db.query.attempts.findMany({
      columns: { id: true },
      where: { id: { in: [...input.answerIds] } },
    }),
  ]);

  const found = new Set([...takes, ...attempts].map((row) => row.id));

  const disputedIds = takes
    .filter((take) => take.disputedAt && take.userId === userId)
    .map((take) => take.id);

  const droppedIds = input.answerIds.filter((id) => !found.has(id));
  const uncountedIds = [...disputedIds, ...droppedIds];

  return { answerIds: input.answerIds.filter((id) => !uncountedIds.includes(id)), uncountedIds };
}
