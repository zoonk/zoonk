import { z } from "zod";

/** What a question asks for. Null for one a teacher wrote without saying. */
export const askedSkillSchema = z
  .object({ id: z.string(), name: z.string() })
  .meta({ id: "AskedSkill" })
  .nullable();

type AskedSkill = z.output<typeof askedSkillSchema>;

/**
 * One student's questions under the skill each one asks, in the order their test first asked it, so a result says
 * what they know. Those of no skill come last.
 */
export function groupBySkill<Question extends { skill: AskedSkill }>(
  questions: readonly Question[],
): { questions: Question[]; skill: AskedSkill }[] {
  const groups = [...Map.groupBy(questions, ({ skill }) => skill?.id ?? null).values()].map(
    (own) => ({ questions: own, skill: own[0]?.skill ?? null }),
  );

  return groups.toSorted((a, b) => Number(a.skill === null) - Number(b.skill === null));
}

/** The names each question's skill goes by, which a read adds once its transaction is over. */
export function withSkillNames<Question extends { skill: AskedSkill }>(
  questions: readonly Question[],
  names: readonly { id: string; name: string }[],
): Question[] {
  const nameOf = new Map(names.map(({ id, name }) => [id, name]));

  return questions.map((question) => {
    const name = question.skill && nameOf.get(question.skill.id);
    return { ...question, skill: question.skill && name ? { ...question.skill, name } : null };
  });
}

export const skillPointsSchema = z
  .object({ outOf: z.number(), points: z.number(), skill: askedSkillSchema })
  .meta({ id: "SkillPoints" });
