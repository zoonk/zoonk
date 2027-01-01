import "server-only";
import { type ContentStage } from "@zoonk/db/enums";
import { type PracticeCandidate, readPracticeSkill } from "../../library/items/practice-bank";
import { showWithAnswer } from "../tests/show-asked";
import { STAGES, canBeAsked, listStagesToAsk } from "./old-enough";
import { pickPractice } from "./pick-practice";
import { copyBankQuestions } from "./practice-questions";

/** Their own age's questions on a skill, or an easier age's when theirs has none. */
export function pickStage<Candidate extends PracticeCandidate>({
  age,
  candidates,
  skillId,
}: {
  age: number;
  candidates: readonly Candidate[];
  skillId: string;
}): Candidate[] {
  const own = STAGES.find(
    (stage) =>
      canBeAsked({ age, stage }) &&
      candidates.some((item) => item.stage === stage && item.skillId === skillId),
  );

  return own === undefined ? [] : candidates.filter(({ stage }) => stage === own);
}

export type PracticeToGive = {
  /** The bank's questions, in the order they'll be asked. */
  questions: ReturnType<typeof showWithAnswer>[];
  skillId: string;
  /** Whom the questions were written for. */
  stage: ContentStage | null;
  title: string;
};

/**
 * What practice on a skill would ask students of this age: their own age's questions, and an easier age's
 * only when theirs has none. Null when nothing fits.
 */
export async function getPracticeToGive({
  age,
  askedItemIds,
  skillId,
}: {
  age: number;
  askedItemIds: readonly string[];
  skillId: string;
}): Promise<PracticeToGive | null> {
  const skill = await readPracticeSkill({ skillId, stages: listStagesToAsk(age) });

  if (!skill) {
    return null;
  }

  const { candidates } = skill;
  const itemIds = pickPractice({ answeredItemIds: new Set(askedItemIds), candidates, skillId });

  const copied = await copyBankQuestions(itemIds);

  return copied.length > 0
    ? {
        questions: copied.map(({ question }) => showWithAnswer(question)),
        skillId,
        stage: candidates[0]?.stage ?? null,
        title: skill.name,
      }
    : null;
}
