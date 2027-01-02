import "server-only";
import { z } from "zod";
import { findFollowed } from "../classes/find-followed";
import { listExamAsks } from "../library/exam-lists";
import { type SkillCode, followedSchema, listSkillCodes, toFollowed } from "../library/skill-codes";
import { type YearRules } from "../places/year-schema";
import { type ReadTest } from "./hold-test";

/** Where the codes of a test's questions are: in the exam it was drafted from, and in what its class follows. */
export const codesFromSchema = z.object({
  exam: z
    .object({ framework: z.string(), gradeKey: z.string(), subjectKey: z.string() })
    .nullable(),
  followed: followedSchema,
});
type CodesFrom = z.output<typeof codesFromSchema>;

export function findCodesFrom({
  rules: yearRules,
  test: {
    row: { classSubject },
    rules: { exam },
  },
}: {
  rules: YearRules;
  test: Pick<ReadTest, "row" | "rules">;
}): CodesFrom {
  const { schoolClass, subjectKey } = classSubject;
  const [gradeKey = ""] = schoolClass.gradeKeys;

  return {
    exam: exam?.framework
      ? { framework: exam.framework, gradeKey: exam.gradeKey, subjectKey }
      : null,
    followed: toFollowed({
      curriculum: findFollowed({ gradeKey, rules: yearRules, subject: classSubject }),
      gradeKey,
      rules: yearRules,
    }),
  };
}

/**
 * The official codes of each thing asked, in the same order. Only a question picked for a code of the exam says anything
 * of it. Any other has the curriculum's.
 */
export async function nameCodes({
  asked,
  from: { exam, followed },
}: {
  asked: readonly { askId: string | null; skillId: string | null }[];
  from: CodesFrom;
}): Promise<SkillCode[][]> {
  const [asks, ofSkills] = await Promise.all([
    exam && asked.some(({ askId }) => askId) ? listExamAsks(exam) : [],
    listSkillCodes({ followed, skillIds: asked.flatMap(({ skillId }) => skillId ?? []) }),
  ]);

  return asked.map(({ askId, skillId }) => {
    const ask = asks.find(({ id }) => id === askId);

    return ask?.code ? [{ code: ask.code, itemId: ask.id }] : (ofSkills.get(skillId ?? "") ?? []);
  });
}
