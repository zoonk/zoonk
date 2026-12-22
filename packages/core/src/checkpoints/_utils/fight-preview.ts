import "server-only";
import { loadListeningSkillIds } from "../../exams/listening/listening-skills";
import { loadQuestionBank } from "../../library/items/load-question-bank";
import { readBlockPayload } from "../../sessions/block-payload";
import { loadPathFacts } from "../../stops/_utils/path-facts";
import { planStopBlock } from "../../stops/_utils/stop-blocks";
import { findStopTarget } from "../../stops/_utils/stop-target";
import { loadFightQuestions } from "./fight-questions";
import { type OwnedChallenge } from "./owned-challenge";

export type FightPreview = { itemIds: string[]; recordings: boolean; skillIds: string[] };

/** What a fight nobody started would ask now. Null for one that's over, or that isn't on the path. */
export async function loadFightPreview({
  goal,
  item,
  now,
  userId,
}: OwnedChallenge): Promise<FightPreview | null> {
  const facts = item.kind === "boss" ? await loadPathFacts({ goal, now }) : null;
  const key = facts?.items.find(({ id }) => id === item.id)?.key;
  const target = facts && key ? findStopTarget({ facts, stopKey: key }) : null;

  const plan =
    facts && target?.kind === "path" ? await planStopBlock({ facts, goal, now, target }) : null;

  if (plan?.status !== "ready") {
    return null;
  }

  const { skillIds } = readBlockPayload(plan.block);

  const questions = await loadFightQuestions({
    bank: await loadQuestionBank({ goal, graph: facts?.graph }),
    examBlueprintId: goal.examBlueprintId,
    listeningSkillIds: await loadListeningSkillIds(goal.id),
    skillIds,
    userId,
  });

  return { ...questions, skillIds };
}
