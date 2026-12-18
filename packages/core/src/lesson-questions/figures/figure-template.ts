import { DRAWN_FORMS, type LensForm } from "@zoonk/ai/tasks/profile/lens-catalog";
import { type DrawFigureTemplate } from "@zoonk/ai/tasks/tutor/draw-figure";
import { type DrawnForm } from "@zoonk/ai/tasks/tutor/goal-tutor-cards";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import {
  type ExploreTemplateId,
  getActivityTemplate,
} from "../../library/activities/activity-templates";

/**
 * The lessons' own component each drawn form fills: the formula model draws exact diagrams with
 * shapes, a model the learner moves and a chart with its plot.
 */
const FORM_TEMPLATES = {
  chart: "formulaModel",
  code: "codeRunner",
  diagram: "formulaModel",
  explorable: "formulaModel",
  timeline: "timeline",
} as const satisfies Record<DrawnForm, ExploreTemplateId>;

export function isDrawnForm(form: string): form is DrawnForm {
  return DRAWN_FORMS.some((drawn) => drawn === form);
}

/** The first form of a change the app can draw, which its card shows the screen in. */
export function findDrawnForm(forms: readonly LensForm[]): DrawnForm | null {
  return forms.find((form) => isDrawnForm(form)) ?? null;
}

export function getFigureTemplateId(form: DrawnForm): ExploreTemplateId {
  return FORM_TEMPLATES[form];
}

/** What the formula model draws for each form: an exact drawing with shapes, or a plot. */
const FORM_RULES: Partial<Record<DrawnForm, string>> = {
  chart: "Draw it as a plot of one output across one slider: give `plot`, and leave out `shapes`.",
  diagram:
    "Draw it as an exact drawing with `shapes`, whose numbers follow the sliders: leave out `plot` and `compareAt`.",
  explorable:
    "Draw it as a drawing with `shapes` that the learner changes with the sliders: leave out `plot` and `compareAt`.",
};

export function describeFigureTemplate(form: DrawnForm): DrawFigureTemplate {
  const id = getFigureTemplateId(form);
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

/**
 * The explored activity for a drawing's fields, with what code can repair repaired: a formula
 * model keeps only the drawing its form asks for, and a chart's numbers are the screen's example.
 */
export function toFigureContent({ fields, form }: { fields: unknown; form: DrawnForm }) {
  const template = getFigureTemplateId(form);

  if (template !== "formulaModel" || !isJsonObject(fields)) {
    return { fields, template };
  }

  if (form === "chart") {
    const { shapes: _drawing, ...plotted } = fields;
    return { data: { isExample: true }, fields: plotted, template };
  }

  const { compareAt: _compared, plot: _plot, ...drawn } = fields;
  return { fields: drawn, template };
}
