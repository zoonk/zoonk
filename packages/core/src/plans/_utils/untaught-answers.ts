import "server-only";
import { loadBankAnswers } from "../../learner/_utils/load-answer-events";
import { getPlacementGuessRate } from "../../learner/_utils/placement-guess-rate";
import { type UntaughtAnswer } from "../path/exam-knowledge";
import { type ExistingPlanItem } from "../path/plan-items";

type TaughtItem = Pick<ExistingPlanItem, "completedAt" | "kind" | "skillId" | "status">;

/** When this plan first taught each topic: the end of the first lesson studied on it. */
function readFirstTaught(items: readonly TaughtItem[]): Map<string, Date> {
  return items.reduce((first, { completedAt, kind, skillId, status }) => {
    const known = skillId ? first.get(skillId) : undefined;

    return skillId &&
      completedAt &&
      kind === "lesson" &&
      status === "done" &&
      (!known || completedAt < known)
      ? first.set(skillId, completedAt)
      : first;
  }, new Map<string, Date>());
}

export type TopicEvidence = {
  /**
   * The first unaided answer to each question on a topic, oldest first, from before this plan
   * taught it: the Focus test's, a mock's and Review's.
   */
  answers: UntaughtAnswer[];
  /** The last unaided miss on each topic, taught or not. */
  missedAt: ReadonlyMap<string, Date>;
};

/**
 * What the learner's answers say about topics. A mock's blanks aren't answers. Another goal's count
 * too, since what they know isn't any one goal's.
 */
export async function loadTopicEvidence({
  items,
  skillIds,
  userId,
}: {
  items: readonly TaughtItem[];
  skillIds: readonly string[];
  userId: string;
}): Promise<TopicEvidence> {
  const answers = await loadBankAnswers({
    skillIds,
    userId,
    where: { OR: [{ evidence: "independent" }, { isPlacement: true }] },
  });

  const taught = readFirstTaught(items);
  const seen = new Set<string>();

  const untaught = answers.flatMap(({ answeredAt, isCorrect, item, itemId, skillId }) => {
    if (!itemId || !skillId || seen.has(itemId)) {
      return [];
    }

    seen.add(itemId);
    const since = taught.get(skillId);

    return item && (!since || answeredAt < since)
      ? [{ answeredAt, chance: getPlacementGuessRate(item), isCorrect, skillId }]
      : [];
  });

  const missedAt = new Map(
    answers.flatMap(({ answeredAt, isCorrect, skillId }) =>
      skillId && !isCorrect ? [[skillId, answeredAt] as const] : [],
    ),
  );

  return { answers: untaught, missedAt };
}
