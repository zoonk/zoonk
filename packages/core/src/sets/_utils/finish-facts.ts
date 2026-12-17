import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type StoryFacts } from "../../sessions/story-facts";
import { planNextSet } from "./planned-set";
import { loadSetDoneBeat } from "./set-done";
import { loadSetFacts } from "./set-facts";

export type FinishFacts = Pick<StoryFacts, "finishedGoalId" | "finishedSet">;

type Finish = {
  /** The block that was finished; a lesson played outside its stop has none. */
  blockId?: string | null;
  lessonId?: string | null;
  /** The instant the finishing transaction took its lock: a set it finished was finished after. */
  since: Date;
  userId: string;
};

async function findFinishedSet(
  tx: TransactionClient,
  { blockId, lessonId, since, userId }: Finish,
) {
  const served = [
    ...(blockId ? [{ blockId }] : []),
    ...(lessonId ? [{ kind: "lesson" as const, lessonId, status: "done" as const }] : []),
  ];

  return served.length > 0
    ? tx.goalSet.findFirst({
        orderBy: { finishedAt: "desc" },
        select: { goal: true, id: true },
        where: { finishedAt: { gte: since }, goal: { userId }, stops: { some: { OR: served } } },
      })
    : null;
}

/**
 * What a finish left behind for its story: the set it ended, and the goal when nothing is left to
 * study or to win in it. Call in the finishing transaction, once the block's stop is settled and
 * its plan items are checked. Empty for a finish that ended no set.
 */
export async function loadFinishFacts(tx: TransactionClient, finish: Finish): Promise<FinishFacts> {
  const set = await findFinishedSet(tx, finish);

  if (!set) {
    return {};
  }

  const facts = await loadSetFacts({ client: tx, goal: set.goal, now: finish.since });

  const goalFinished =
    facts !== null &&
    !facts.openSet &&
    !facts.pathPending &&
    planNextSet({
      items: facts.items,
      longTask: facts.longTask,
      phaseChallengesRequired: facts.phaseChallengesRequired,
      practice: facts.practice,
      prerequisites: facts.prerequisites,
      sets: facts.sets,
    }).status === "finished";

  const beat = await loadSetDoneBeat({ client: tx, goalFinished, setId: set.id });

  if (!beat) {
    return {};
  }

  const { id: _id, kind: _kind, ...finishedSet } = beat;

  return { finishedSet, ...(goalFinished && { finishedGoalId: set.goal.id }) };
}

/**
 * Keeps a finished lesson's facts with the story facts its block already holds, or its run's when
 * the lesson was played outside a block. A lesson's finish writes its story facts before its plan
 * items are checked, so these join them after.
 */
export async function keepLessonFinishFacts(
  tx: TransactionClient,
  { blockId, lessonId, runId, since, userId }: Finish & { runId: string },
): Promise<void> {
  const facts = await loadFinishFacts(tx, { blockId, lessonId, since, userId });

  if (!facts.finishedSet) {
    return;
  }

  const added = JSON.stringify(facts);

  await (blockId
    ? tx.$executeRaw`
        UPDATE study_session_blocks
        SET payload = jsonb_set(payload, '{storyFacts}', (payload -> 'storyFacts') || ${added}::jsonb)
        WHERE id = ${blockId}::uuid AND payload ? 'storyFacts'
      `
    : tx.$executeRaw`
        UPDATE learning_events
        SET content_ids =
          jsonb_set(content_ids, '{storyFacts}', (content_ids -> 'storyFacts') || ${added}::jsonb)
        WHERE id = ${runId}::uuid AND content_ids ? 'storyFacts'
      `);
}
