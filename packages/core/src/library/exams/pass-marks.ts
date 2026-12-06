import { type ExamBlueprint, type Goal } from "@zoonk/db";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { z } from "zod";
import { type ExamStructure } from "./blueprint-contract";

const MAX_PASS_MARKS = 3;

export const passMarksSchema = z
  .object({
    language: z
      .string()
      .meta({
        description:
          "The language the texts are in: the learner's when the notice's words were translated, the notice's otherwise",
      }),
    texts: z.array(z.string()).min(1),
  })
  .meta({ id: "PassMarks" });

export type PassMarks = z.infer<typeof passMarksSchema>;

/** `structure` is the exam as the learner reads it, so its rules are already in their language. */
export function getPassMarks({
  blueprint,
  goal,
  structure,
}: {
  blueprint: Pick<ExamBlueprint, "language">;
  goal: Partial<Pick<Goal, "language">> | null;
  structure: ExamStructure;
}): PassMarks | null {
  const rules = structure.rules.filter((rule) => rule.kind === "passMark").slice(0, MAX_PASS_MARKS);

  if (rules.length === 0) {
    return null;
  }

  return {
    language: goal?.language ? getBaseLanguage(goal.language) : blueprint.language,
    texts: rules.map((rule) => rule.text),
  };
}
