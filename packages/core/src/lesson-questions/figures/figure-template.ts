import { type LensForm } from "@zoonk/ai/tasks/profile/lens-catalog";
import { type DrawFigureTemplate } from "@zoonk/ai/tasks/tutor/draw-figure";
import { DRAWN_FORMS, type DrawnForm } from "@zoonk/ai/tasks/tutor/goal-tutor-cards";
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

export function describeFigureTemplate(form: DrawnForm): DrawFigureTemplate {
  const id = getFigureTemplateId(form);
  const template = getActivityTemplate(id);

  if (!template) {
    throw new Error(`Unknown figure template ${id}`);
  }

  const schema = z.toJSONSchema(template.fields, { io: "input", unrepresentable: "any" });
  return { description: template.description, id, schema: JSON.stringify(schema) };
}
