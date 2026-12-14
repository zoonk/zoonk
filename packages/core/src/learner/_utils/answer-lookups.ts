import "server-only";
import { type LearnerSkill, type TransactionClient } from "@zoonk/db";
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

/** The surviving skill an answer counts for and the learner's memory of it before this answer. */
export async function loadAnswerSkill({
  lookups,
  skillId: askedSkillId,
  transaction,
  userId,
}: {
  lookups?: AnswerLookups;
  skillId: string | null;
  transaction: TransactionClient;
  userId: string;
}): Promise<{ before: LearnerSkill | null; skillId: string | null; written: boolean }> {
  if (!askedSkillId) {
    return { before: null, skillId: null, written: false };
  }

  const { survivorOf, written } =
    lookups ?? (await loadAnswerLookups({ skillIds: [askedSkillId], transaction, userId }));

  const skillId = survivorOf(askedSkillId);

  const before = await transaction.learnerSkill.findUnique({
    where: { userSkill: { skillId, userId } },
  });

  return { before, skillId, written: written.has(skillId) };
}
