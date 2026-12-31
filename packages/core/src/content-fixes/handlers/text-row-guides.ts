import { type FixScope } from "../_utils/fix-scope";
import { COVER_FIELDS, COVER_RULES } from "./lesson-cover-fields";

export type TextModel = "Chapter" | "Course" | "Lesson";

const FIELDS = {
  Chapter: ["title", "description", "objectives"],
  Course: ["title", "description", "landingPage"],
  Lesson: ["title", "description", "summary", "canDo", "relatedQuestions"],
} as const satisfies Record<TextModel, readonly string[]>;

const LESSON_RULES =
  "A lesson that isn't being written, with no new version waiting. Until it's written, only title, description and canDo, which its writer reads. summary keeps its shape and its ideas in order; each idea may change only its label and text.";

/** Only staff see and change a lesson's cover, so a company isn't told it's there. */
export const TEXT_GUIDES = {
  Chapter: { fields: FIELDS.Chapter, rules: "Public chapters only. Its address keeps its slug." },
  Course: {
    fields: FIELDS.Course,
    rules:
      "Public courses only. Its address keeps its slug. One on a company's page changes its title and line with AcademyCourse instead.",
  },
  Lesson: {
    company: { fields: FIELDS.Lesson, rules: LESSON_RULES },
    fields: [...FIELDS.Lesson, ...COVER_FIELDS],
    rules: `Public lessons only. ${LESSON_RULES} ${COVER_RULES}`,
  },
} as const satisfies Record<TextModel, object>;

export function textFieldsOf(model: TextModel, { kind }: FixScope): readonly string[] {
  return kind === "staff" ? TEXT_GUIDES[model].fields : FIELDS[model];
}
