import "server-only";
import { z } from "zod";
import { type OfficialItem, formatOfficialItems } from "../_utils/lesson-curriculum";
import promptTemplate from "./change-school-class.prompt.md";
import { type SchoolTaskOptions, runSchoolTask } from "./run-school-task";
import { type SchoolClass, schoolClassSchema } from "./school-class-schema";

/**
 * The two that write the best classes: this one also has to be right the first time, with a teacher waiting. On
 * eight changes in five languages read blind (27 Dec 2026), Opus was first in six and never wrong. Sonnet 5.6, at
 * half the cost, lost to it in seven. GPT-6.1 Sol, at a quarter, put cooking oil in every group's tray when the
 * school had no water, and Terra, at an eighth, was last in five.
 */
const CHAIN = ["anthropic/claude-opus-5.6", "google/gemini-4-neon"] as const;

const { activity, behind, bring, goal, mistakes, steps } = schoolClassSchema.shape;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: whether it fits comes before what changes. */
const classChangeSchema = z.object({
  fits: z.boolean(),
  steps: z.array(
    z.object({
      was: z.number().int().nullable(),
      minutes: z.number().int(),
      words: steps.element.omit({ minutes: true }).nullable(),
    }),
  ),
  activity: activity.nullable(),
  bring: bring.nullable(),
  behind: behind.nullable(),
  ahead: behind.nullable(),
  mistakes: mistakes.nullable(),
  goal: goal.nullable(),
  hasCheck: z.boolean(),
  hasWorksheet: z.boolean(),
});
/* oxlint-enable eslint/sort-keys */

export type ClassChange = z.infer<typeof classChangeSchema>;

export type ChangeSchoolClassParams = SchoolTaskOptions & {
  /** The teacher's own words. */
  asked: string;
  class: SchoolClass;
  grade: string;
  item: OfficialItem;
  /** What the class lasts on its day. */
  minutes: number;
  room: readonly string[];
  /** How many it's given to. */
  students: number;
  subject: string;
};

/** Says only what changes, so what a teacher already read stays word for word. `applyClassChange` makes the class. */
export function changeSchoolClass(params: ChangeSchoolClassParams) {
  const { asked, class: given, grade, item, minutes, room, students, subject } = params;

  return runSchoolTask<ClassChange>({
    analytics: params.analytics,
    chain: CHAIN,
    isShared: false,
    language: params.language,
    model: params.model,
    reasoning: params.reasoning,
    schema: classChangeSchema,
    stage: params.stage,
    task: "change-school-class",
    template: promptTemplate,
    useFallback: params.useFallback,
    userPrompt: [
      `SUBJECT: ${subject}`,
      `GRADE: ${grade}`,
      formatOfficialItems([item]),
      `MINUTES: ${minutes}`,
      `STUDENTS: ${students}`,
      `ROOM: ${room.length > 0 ? room.join(", ") : "nothing else"}`,
      `CLASS:\n${JSON.stringify(given, null, 1)}`,
      `ASKED: ${asked}`,
    ].join("\n\n"),
  });
}
