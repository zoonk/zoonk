import { getBaseLanguage } from "@zoonk/utils/languages";
import { z } from "zod";
import { type ExamStructure } from "./blueprint-contract";

const MAX_PASS_MARKS = 3;

export const passMarksSchema = z
  .object({
    language: z
      .string()
      .meta({ description: "The learner's language, used for the pass-mark texts" }),
    texts: z.array(z.string()).min(1),
  })
  .meta({ id: "PassMarks" });

export type PassMarks = z.infer<typeof passMarksSchema>;

/** `structure` is the exam as the learner reads it, so its rules are already in their language. */
export function getPassMarks({
  language,
  structure,
}: {
  language: string;
  structure: ExamStructure | null;
}): PassMarks | null {
  const rules =
    structure?.rules.filter((rule) => rule.kind === "passMark").slice(0, MAX_PASS_MARKS) ?? [];

  if (rules.length === 0) {
    return null;
  }

  return { language: getBaseLanguage(language), texts: rules.map((rule) => rule.text) };
}
