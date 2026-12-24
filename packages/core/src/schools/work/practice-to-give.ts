import "server-only";
import { type ContentStage } from "@zoonk/db/enums";
import { type PracticeCandidate, readPracticeSkill } from "../../library/items/practice-bank";
import { listQuestionTexts } from "./given-rows";
import { isOldEnough } from "./old-enough";
import { pickPractice } from "./pick-practice";
import { copyBankQuestions } from "./practice-questions";
import { toJson } from "./to-json";

/** Oldest first. Null is today's, for teens and adults. */
const STAGES = [null, "youngTeens", "children"] as const satisfies (ContentStage | null)[];

function pickStage({
  age,
  candidates,
  skillId,
}: {
  age: number;
  candidates: readonly PracticeCandidate[];
  skillId: string;
}): PracticeCandidate[] {
  const own = STAGES.find(
    (stage) =>
      isOldEnough({ age, stage }) &&
      candidates.some((item) => item.stage === stage && item.skillId === skillId),
  );

  return own === undefined ? [] : candidates.filter(({ stage }) => stage === own);
}

export type PracticeToGive = {
  /** The bank's questions, in the order they'll be asked. */
  questions: { itemId: string; text: string }[];
  skillId: string;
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
  const skill = await readPracticeSkill(skillId);

  if (!skill) {
    return null;
  }

  const candidates = pickStage({ age, candidates: skill.candidates, skillId });
  const itemIds = pickPractice({ answeredItemIds: new Set(askedItemIds), candidates, skillId });

  const copied = await copyBankQuestions(itemIds);
  const questions = copied.map(({ question }) => question);
  const texts = listQuestionTexts({ content: toJson({ questions }) });

  return questions.length > 0
    ? {
        questions: questions.map(({ id, itemId }) => ({
          itemId: itemId ?? "",
          text: texts.get(id) ?? "",
        })),
        skillId,
        title: skill.name,
      }
    : null;
}
