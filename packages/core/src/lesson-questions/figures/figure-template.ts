import { type DrawFigureTemplate } from "@zoonk/ai/tasks/tutor/draw-figure";
import { DRAWN_FORMS, type DrawnForm } from "@zoonk/ai/tasks/tutor/figure-forms";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import {
  type ExploreTemplateId,
  getActivityTemplate,
} from "../../library/activities/activity-templates";
import { type ActivityIssue } from "../../library/activities/define-activity-template";
import { validateExploreActivity } from "../../library/activities/validate-activity";
import {
  type FigureContent,
  figureContentSchema,
  tableFields,
  workedFields,
} from "../teaching-change-contract";
import { repairFigureMoney } from "./figure-money";

const FORM_TEMPLATES = {
  chart: "formulaModel",
  code: "codeRunner",
  diagram: "formulaModel",
  explorable: "formulaModel",
  table: "table",
  timeline: "timeline",
  workedSteps: "workedSteps",
} as const satisfies Record<DrawnForm, ExploreTemplateId | "table" | "workedSteps">;

export function isDrawnForm(form: string): form is DrawnForm {
  return DRAWN_FORMS.some((drawn) => drawn === form);
}

const FORM_RULES: Partial<Record<DrawnForm, string>> = {
  chart: "Give a plot of an output across a slider.",
  diagram:
    "Use shapes to draw the relationship in this example. Show the starting case on the screen. Leave out plot and compareAt.",
  explorable: "Use shapes and sliders that let the learner vary the example and see what changes.",
};

export function describeFigureTemplate(form: DrawnForm): DrawFigureTemplate {
  const id = FORM_TEMPLATES[form];

  if (id === "table" || id === "workedSteps") {
    const fields = id === "table" ? tableFields : workedFields;

    return {
      description:
        id === "table"
          ? "A table of the screen’s facts."
          : "A worked example in short ordered steps.",
      id,
      schema: JSON.stringify(z.toJSONSchema(fields)),
    };
  }

  const template = getActivityTemplate(id);

  if (!template) {
    throw new Error(`Unknown figure template ${id}`);
  }

  const schema = z.toJSONSchema(template.fields, { io: "input", unrepresentable: "any" });
  const rule = FORM_RULES[form];

  return {
    description: rule ? `${rule} ${template.description}` : template.description,
    id,
    schema: JSON.stringify(schema),
  };
}

export function validateFigure({
  fields,
  form,
  language,
}: {
  language: string;
  fields: unknown;
  form: DrawnForm;
}): { ok: true; content: FigureContent } | { ok: false; issues: ActivityIssue[] } {
  const template = FORM_TEMPLATES[form];

  if (template === "table" || template === "workedSteps") {
    const parsed = figureContentSchema.safeParse({ fields, template });

    return parsed.success
      ? { content: parsed.data, ok: true }
      : {
          issues: parsed.error.issues.map((issue) => ({
            code: "invalidSchema",
            message: issue.message,
            path: issue.path.join("."),
          })),
          ok: false,
        };
  }

  if (template === "formulaModel" && isJsonObject(fields)) {
    if ((form === "chart") === Boolean(fields.shapes)) {
      return {
        issues: [
          {
            code: "inconsistentFields",
            message:
              form === "chart"
                ? "Use a plot instead of shapes"
                : "Use shapes and leave out plot and compareAt",
            path: "fields.shapes",
          },
        ],
        ok: false,
      };
    }

    return validateExploreActivity({
      data: { isExample: true },
      fields: repairFigureMoney(fields, language),
      template,
    });
  }

  return validateExploreActivity({ fields, template });
}
