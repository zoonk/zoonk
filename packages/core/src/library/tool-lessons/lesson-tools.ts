import "server-only";
import { type LessonTool } from "@zoonk/ai/tasks/tool-lesson/write-tool-lesson";
import { z } from "zod";
import { type ActivityTemplate, getActivityTemplate } from "../activities/activity-templates";
import {
  PROGRAM_LANGUAGES,
  PROGRAM_LANGUAGE_IDS,
  isSandboxLanguage,
} from "../activities/programs/program-languages";
import { listPlannerTemplates } from "../activities/writer-templates";
import { isShownTool } from "./_utils/shown-tool";

/**
 * Only a language has endings to complete, and its lessons are written another way. A board of cards
 * is checked as a whole and its misses count, and nothing in a try does: one question at a time tells
 * cases apart instead.
 */
const LEFT_OUT: ReadonlySet<string> = new Set(["categorize", "patternTable"]);

/** A recording is scored in an account of its own, which a school's student doesn't have. */
const NOT_IN_SCHOOL: ReadonlySet<string> = new Set(["speak"]);

const DEVICE_LANGUAGES = PROGRAM_LANGUAGE_IDS.filter((id) => !isSandboxLanguage(id))
  .map((id) => PROGRAM_LANGUAGES[id].name)
  .join(", ");

function withSchoolLimits({ description, id }: { description: string; id: string }): string {
  return id === "codeRunner"
    ? `${description} At a school it runs only programs in ${DEVICE_LANGUAGES}, so one in another language is told with \`none\`.`
    : description;
}

/** The tools a lesson can be practiced on, for the brief that picks one. */
export function listLessonTools({ forSchool = false }: { forSchool?: boolean } = {}): {
  description: string;
  id: string;
}[] {
  return listPlannerTemplates().flatMap(({ description, id }) =>
    LEFT_OUT.has(id) || (forSchool && NOT_IN_SCHOOL.has(id))
      ? []
      : [{ description: forSchool ? withSchoolLimits({ description, id }) : description, id }],
  );
}

/** A tune or a rhythm is new on every try, so each one plays before it asks. */
const HEARD_TOOLS: ReadonlySet<string> = new Set(["notationPlayer", "rhythmTapper"]);

/** What the lesson says over the work, which some tools keep in a field of their own. */
const PROBLEM_FIELDS: Readonly<Record<string, string>> = {
  findError: "problem",
  patternTester: "task",
  shortWriting: "situation",
  speak: "situation",
};

export function getProblemField({ id }: ActivityTemplate): string | null {
  return PROBLEM_FIELDS[id] ?? null;
}

/** What code fills in by itself, so nobody writes it twice: the lesson's words, and what a query gives. */
function filledFields(template: ActivityTemplate): string[] {
  return template.id === "sqlPlayground"
    ? ["expected", "tables"]
    : [getProblemField(template) ?? []].flat();
}

function withoutFields(
  schema: z.core.JSONSchema.JSONSchema,
  names: readonly string[],
): z.core.JSONSchema.JSONSchema {
  const { $schema: _version, ...rest } = schema;

  return {
    ...rest,
    ...(rest.oneOf && { oneOf: rest.oneOf.map((option) => withoutFields(option, names)) }),
    ...(rest.properties && {
      properties: Object.fromEntries(
        Object.entries(rest.properties).filter(([name]) => !names.includes(name)),
      ),
      required: rest.required?.filter((name) => !names.includes(name)),
    }),
  };
}

/** A tool as the writer of a lesson on it reads it. Null when there's no such tool. */
export function describeLessonTool(
  id: string | null,
  { forSchool = false }: { forSchool?: boolean } = {},
): LessonTool | null {
  const template = id === null ? null : getActivityTemplate(id);

  if (!template || template.writtenByCode || LEFT_OUT.has(template.id)) {
    return null;
  }

  const { checks, description, presentation, writtenContent } = template;

  const schema = z.toJSONSchema(writtenContent.shape.fields, {
    io: "input",
    unrepresentable: "any",
  });

  return {
    description: `${forSchool ? withSchoolLimits({ description, id: template.id }) : description} On a try: ${presentation.exercise} After it: ${presentation.result}`,
    heard: HEARD_TOOLS.has(template.id),
    id: template.id,
    number: checks.some((kind) => kind === "numeric"),
    schema: JSON.stringify(withoutFields(schema, filledFields(template))),
    shows: isShownTool(template.id),
  };
}
