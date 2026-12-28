import { type DrawFigureTemplate } from "@zoonk/ai/tasks/tutor/draw-figure";
import { DRAWN_FORMS, type DrawnForm } from "@zoonk/ai/tasks/tutor/figure-forms";
import { isJsonObject } from "@zoonk/utils/json";
import { type NumericDomain, niceDomain } from "@zoonk/utils/plot-scale";
import { z } from "zod";
import { outputSchema, variableSchema } from "../../library/activities/activity-schemas";
import {
  type ExploreTemplateId,
  getActivityTemplate,
} from "../../library/activities/activity-templates";
import { type ActivityIssue } from "../../library/activities/define-activity-template";
import { sampleFormula } from "../../library/activities/expression/sample-formula";
import {
  duplicateIssues,
  evaluateOrNull,
  issue,
  onGrid,
} from "../../library/activities/templates/_utils/template-helpers";
import { formulaModelTemplate } from "../../library/activities/templates/formula-model";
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

const chartFields = formulaModelTemplate.fields
  .pick({ title: true })
  .extend({
    outputs: z.array(outputSchema).min(1).max(2),
    variables: z.array(variableSchema).length(1),
  });

const MIN_AXIS_GAP = 0.05;
const ENDPOINT_PRECISION = 1e-11;

function nearEnd({ value, domain: [min, max] }: { value: number; domain: NumericDomain }) {
  return [min, max].some((end) => {
    const distance = Math.abs(value - end);
    return distance > Math.abs(end) * ENDPOINT_PRECISION && distance < (max - min) * MIN_AXIS_GAP;
  });
}

function chartIssues(fields: unknown): ActivityIssue[] {
  const parsed = chartFields.safeParse(fields);

  if (!parsed.success) {
    return parsed.error.issues.map((error) =>
      issue("invalidSchema", ["fields", ...error.path].join("."), error.message),
    );
  }

  const { outputs, title, variables } = parsed.data;
  const [axis] = variables;
  const [output] = outputs;

  if (!axis || !output) {
    return [];
  }

  const labels = [title, ...[axis, ...outputs].flatMap((item) => [item.label, item.unit])];
  const markup = labels.find((label) => label && /[\\^_]/u.test(label));
  const { initial, max, min, name } = axis;

  const fixed = outputs.find(({ formula }) => {
    const steps = sampleFormula({
      domain: [min, max],
      formula,
      samples: (max - min) / axis.step,
      variable: name,
    });

    return steps.every(({ y }) => y === steps[0]?.y);
  });

  const start = evaluateOrNull(output.formula, { [name]: initial });
  const points = sampleFormula({ domain: [min, max], formula: output.formula, variable: name });
  const domain = niceDomain(points.map((point) => point.y));

  return [
    ...duplicateIssues(
      outputs.map(({ label }) => label),
      "fields.outputs",
      "Reading",
    ),
    fixed !== undefined &&
      issue(
        "missingInteraction",
        "fields.outputs",
        `The reading "${fixed.label}" must change with the slider. Show the changing result at each step, not a fixed factor`,
      ),
    markup !== undefined &&
      issue("inconsistentFields", "fields", `Replace markup in "${markup}" with plain words`),
    !onGrid(axis, max) &&
      issue("inconsistentFields", "fields.variables", "The last value must land on a slider step"),
    (start === null ||
      nearEnd({ domain: [min, max], value: initial }) ||
      nearEnd({ domain, value: start })) &&
      issue(
        "inconsistentFields",
        "fields",
        "The starting dot blends into an axis end. Start at the worked example, never an invented midpoint. Keep the full example on a readable linear scale.",
      ),
  ].filter((problem) => problem !== false);
}

const drawingFields = formulaModelTemplate.fields
  .omit({ compareAt: true, plot: true })
  .required({ shapes: true });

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

  if (id === "formulaModel") {
    const chart = form === "chart";

    return {
      description: chart
        ? "The app plots the first output against one slider. Use one output unless a second numeric readout is needed to show the example. The app draws the axes and curve."
        : "Draw the relationship with shapes that change when the learner moves a control.",
      id,
      schema: JSON.stringify(z.toJSONSchema(chart ? chartFields : drawingFields, { io: "input" })),
    };
  }

  const template = getActivityTemplate(id);

  if (!template) {
    throw new Error(`Unknown figure template ${id}`);
  }

  const schema = z.toJSONSchema(template.fields, { io: "input", unrepresentable: "any" });

  return { description: template.description, id, schema: JSON.stringify(schema) };
}

type FigureCheck = { ok: true; content: FigureContent } | { ok: false; issues: ActivityIssue[] };

function toFigure(checked: ReturnType<typeof validateExploreActivity>): FigureCheck {
  return checked.ok ? { content: figureContentSchema.parse(checked.content), ok: true } : checked;
}

export function validateFigure({
  fields,
  form,
  language,
}: {
  language: string;
  fields: unknown;
  form: DrawnForm;
}): FigureCheck {
  const template = FORM_TEMPLATES[form];

  if (template === "table" || template === "workedSteps") {
    const parsed = figureContentSchema.safeParse({ fields, template });

    return parsed.success
      ? { content: parsed.data, ok: true }
      : {
          issues: parsed.error.issues.map((error) =>
            issue("invalidSchema", error.path.join("."), error.message),
          ),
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

    const checked = validateExploreActivity({
      fields: repairFigureMoney(fields, language),
      template,
    });

    if (!checked.ok) {
      return checked;
    }

    const issues = form === "chart" ? chartIssues(checked.content.fields) : [];
    return issues.length > 0 ? { issues, ok: false } : toFigure(checked);
  }

  return toFigure(validateExploreActivity({ fields, template }));
}
