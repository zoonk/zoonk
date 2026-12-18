import { LENS_FORMS, type LensForm } from "@zoonk/ai/tasks/profile/lens-catalog";
import { type TeachingChange, type TutorFigure } from "@zoonk/db";
import { exploreActivitySchema } from "../../library/activities/activity-templates";
import { type TeachingChangeView, type TutorFigureView } from "../teaching-change-contract";

function isLensForm(value: string): value is LensForm {
  return LENS_FORMS.some((form) => form === value);
}

export function toTutorFigureView(figure: TutorFigure | null): TutorFigureView | null {
  if (!figure || !isLensForm(figure.form)) {
    return null;
  }

  const content =
    figure.status === "ready"
      ? (exploreActivitySchema.safeParse(figure.content).data ?? null)
      : null;

  return {
    content,
    form: figure.form,
    id: figure.id,
    status: figure.status === "ready" && !content ? "failed" : figure.status,
  };
}

/** The screen's drawing is part of the change only while it's coming or there. */
export function toTeachingChangeView({
  change,
  figure,
  hasPlanChange,
}: {
  change: TeachingChange;
  figure: TutorFigureView | null;
  hasPlanChange: boolean;
}): TeachingChangeView {
  const drawing = figure?.status === "drawing";
  const screen = drawing || figure?.status === "ready";

  return {
    canApply: change.status === "proposed" && !drawing,
    forms: change.forms.filter((form: string) => isLensForm(form)),
    id: change.id,
    reach: [
      ...(screen ? (["screen"] as const) : []),
      "lessons" as const,
      ...(hasPlanChange ? (["plan"] as const) : []),
    ],
    status: change.status,
    text: change.text,
  };
}
