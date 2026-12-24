import { isJsonObject } from "@zoonk/utils/json";
import { type z } from "zod";
import { verifyPlay } from "../instruments/verify-play";
import {
  type ActivityStepContent,
  type ActivityTemplate,
  type ExploreActivityContent,
  activityContentSchema,
  exploresSolved,
  getActivityTemplate,
  isExploreTemplate,
} from "./activity-templates";
import { type ActivityIssue } from "./define-activity-template";
import { writtenExploreActivitySchema } from "./explore-activity-schema";
import { sampleExpression } from "./expression/sample-expression";
import { issue } from "./templates/_utils/template-helpers";
import { checkIssues } from "./validate-check";

type ActivityValidationResult =
  | { content: ActivityStepContent; ok: true }
  | { issues: ActivityIssue[]; ok: false };

function toIssue(zodIssue: z.core.$ZodIssue): ActivityIssue {
  return issue("invalidSchema", zodIssue.path.map(String).join("."), zodIssue.message);
}

function formulaIssues(template: ActivityTemplate, fields: unknown): ActivityIssue[] {
  return template.listFormulas(fields).flatMap((formula) => {
    const sampled = sampleExpression(formula);

    if (sampled.ok) {
      return [];
    }

    const at = sampled.point ? ` at ${JSON.stringify(sampled.point)}` : "";
    return [issue("formulaFails", formula.path, `${sampled.error}${at}`)];
  });
}

function dataIssues(
  template: ActivityTemplate,
  content: { data?: unknown; fields: unknown },
): ActivityIssue[] {
  if (!template.showsData(content.fields)) {
    return [];
  }

  if (!isJsonObject(content.data)) {
    return [
      issue(
        "missingDataSource",
        "data",
        template.drawsData
          ? "Draw its data from a DATA table or mark it as an example"
          : "Mark its data as an example",
      ),
    ];
  }

  const unbound = template.drawsData
    ? 'Only data drawn from a DATA table names a source: set `data` to `{ "table", "observations" }` or to `{ "isExample": true }`'
    : "This template can't show a table's cells: set `data` to `{ \"isExample\": true }` and name no source";

  return "source" in content.data && (!template.drawsData || content.data.drawnFrom === undefined)
    ? [issue("unboundDataSource", "data", unbound)]
    : [];
}

function fieldIssues(
  template: ActivityTemplate,
  content: ActivityStepContent | ExploreActivityContent,
): ActivityIssue[] {
  return [
    ...dataIssues(template, content),
    ...formulaIssues(template, content.fields),
    ...template.verifyFields(content.fields),
    ...template.verifyCheck(content),
    // Here instead of its template, which every lesson screen loads: the instruments stay on the server.
    ...(content.template === "play" ? verifyPlay(content.fields) : []),
  ];
}

function ruleIssues(content: ActivityStepContent): ActivityIssue[] {
  const template = getActivityTemplate(content.template);

  if (!template) {
    return [issue("unknownTemplate", "template", `Unknown template "${content.template}"`)];
  }

  return [...fieldIssues(template, content), ...checkIssues(template, content)];
}

/** A practice as its writer sends it, turned into the activity that's stored, then checked. */
export function validateWrittenActivity(input: unknown): ActivityValidationResult {
  const template =
    isJsonObject(input) && typeof input.template === "string"
      ? getActivityTemplate(input.template)
      : null;

  if (!template || !isJsonObject(input) || input.check === undefined || input.check === null) {
    return validateActivity(input);
  }

  const written = template.storedContent.safeParse(input);

  return written.success
    ? validateActivity(written.data)
    : { issues: written.error.issues.map((zodIssue) => toIssue(zodIssue)), ok: false };
}

export function validateActivity(input: unknown): ActivityValidationResult {
  if (!isJsonObject(input)) {
    return { issues: [issue("invalidSchema", "", "An activity must be an object")], ok: false };
  }

  if (typeof input.template !== "string" || !getActivityTemplate(input.template)) {
    return {
      issues: [
        issue(
          "unknownTemplate",
          "template",
          `Unknown template ${JSON.stringify(input.template) ?? "(missing)"}`,
        ),
      ],
      ok: false,
    };
  }

  if (input.check === undefined || input.check === null) {
    return {
      issues: [
        issue("missingCheck", "check", "An activity needs a check tied to what the learner does"),
      ],
      ok: false,
    };
  }

  const parsed = activityContentSchema.safeParse(input);

  if (!parsed.success) {
    return { issues: parsed.error.issues.map((zodIssue) => toIssue(zodIssue)), ok: false };
  }

  const issues = ruleIssues(parsed.data);

  if (issues.length > 0) {
    return { issues, ok: false };
  }

  return { content: parsed.data, ok: true };
}

type ExploreValidationResult =
  | { content: z.infer<typeof writtenExploreActivitySchema>; ok: true }
  | { issues: ActivityIssue[]; ok: false };

function solvedStateIssues(template: ActivityTemplate, fields: unknown): ActivityIssue[] {
  return exploresSolved(template.id) && !template.computeExpected(fields)
    ? [issue("answerMismatch", "fields", "Code can't compute the end state this template shows")]
    : [];
}

export function validateExploreActivity(input: unknown): ExploreValidationResult {
  if (!isJsonObject(input) || typeof input.template !== "string") {
    return {
      issues: [issue("invalidSchema", "", "An explored activity names its template")],
      ok: false,
    };
  }

  const template = getActivityTemplate(input.template);

  if (!template || !isExploreTemplate(input.template)) {
    return {
      issues: [
        issue(
          "unknownTemplate",
          "template",
          `"${input.template}" can't be explored on an explanation screen`,
        ),
      ],
      ok: false,
    };
  }

  const parsed = writtenExploreActivitySchema.safeParse(input);

  if (!parsed.success) {
    return { issues: parsed.error.issues.map((zodIssue) => toIssue(zodIssue)), ok: false };
  }

  const issues = [
    ...fieldIssues(template, parsed.data),
    ...solvedStateIssues(template, parsed.data.fields),
  ];

  if (issues.length > 0) {
    return { issues, ok: false };
  }

  return { content: parsed.data, ok: true };
}
