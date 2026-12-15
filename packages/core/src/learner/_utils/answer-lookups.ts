import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { loadExamWritingSkillIdsForLearner } from "../writing-skills";
import { loadSkillSurvivors } from "./update-learner-skill";

/** What every answer in one transaction reads the same way, loaded once for all of them. */
export type AnswerLookups = {
  survivorOf: (skillId: string) => string;
  /** Exam writing skills, which only graded essays move. */
  written: ReadonlySet<string>;
};

export async function loadAnswerLookups({
  skillIds,
  transaction,
  userId,
}: {
  skillIds: readonly string[];
  transaction: TransactionClient;
  userId: string;
}): Promise<AnswerLookups> {
  const survivorOf = await loadSkillSurvivors(skillIds, transaction);

  const written = await loadExamWritingSkillIdsForLearner({
    skillIds: [...new Set(skillIds.map((skillId) => survivorOf(skillId)))],
    tx: transaction,
    userId,
  });

  return { survivorOf, written };
}
