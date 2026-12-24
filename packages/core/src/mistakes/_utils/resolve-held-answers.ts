import "server-only";
import { type Filter, and, or, prisma } from "@zoonk/db";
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
  held,
  heldScope,
  input,
  sweep = false,
  userId,
}: {
  held?: Filter<"SpokenTake">;
  heldScope?: "named" | "none";
  input: MistakePracticeFinishInput;
  sweep?: boolean;
  userId: string;
}): Promise<{ answerIds: string[]; uncountedIds: string[] }> {
  const { answerIds, blockId } = input;

  const inRun: Filter<"SpokenTake"> = (take, tools) =>
    and(
      or(
        ...(answerIds.length > 0 ? [take.id.in(answerIds)] : []),
        ...(blockId && heldScope !== "named" ? [take.practiceBlockId.eq(blockId)] : []),
      ),
      take.surface.eq("replay"),
      ...(held ? [held(take, tools)] : []),
    );

  if (heldScope !== "none") {
    await countHeldTakes({
      keepReplayForSettlement: sweep,
      platform: sweep ? null : undefined,
      userId,
      where: inRun,
    });
  }

  if (input.answerIds.length === 0) {
    return { answerIds: [], uncountedIds: [] };
  }

  const [takes, attempts] = await Promise.all([
    prisma.orm.public.SpokenTake.where((row) => row.id.in(input.answerIds))
      .select("disputedAt", "id", "userId")
      .all(),
    prisma.orm.public.Attempt.where((row) => row.id.in(input.answerIds))
      .select("id")
      .all(),
  ]);

  const found = new Set([...takes, ...attempts].map((row) => row.id));

  const disputedIds = takes
    .filter((take) => take.disputedAt && take.userId === userId)
    .map((take) => take.id);

  const droppedIds = input.answerIds.filter((id) => !found.has(id));
  const uncountedIds = [...disputedIds, ...droppedIds];

  return { answerIds: input.answerIds.filter((id) => !uncountedIds.includes(id)), uncountedIds };
}
