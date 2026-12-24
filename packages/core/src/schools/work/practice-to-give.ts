import "server-only";
import { z } from "zod";
import { type PracticeCandidate, readPracticeSkill } from "../../library/items/practice-bank";
import { contentStageSchema } from "../library/library-contract";
import { listQuestionTexts } from "./given-rows";
import { STAGES, isOldEnough } from "./old-enough";
import { pickPractice } from "./pick-practice";
import { copyBankQuestions } from "./practice-questions";
import { toJson } from "./to-json";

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
      isOldEnough({ age, stage }) &&
      candidates.some((item) => item.stage === stage && item.skillId === skillId),
  );

  return own === undefined ? [] : candidates.filter(({ stage }) => stage === own);
}

export const practiceToGiveSchema = z.object({
  /** The bank's questions, in the order they'll be asked. */
  questions: z.array(z.object({ itemId: z.string(), text: z.string() })),
  skillId: z.string(),
  /** Whom the questions were written for. */
  stage: contentStageSchema.nullable(),
  title: z.string(),
});
export type PracticeToGive = z.output<typeof practiceToGiveSchema>;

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
        stage: candidates[0]?.stage ?? null,
        title: skill.name,
      }
    : null;
}
