import { type TeachingChange, type TutorFigure } from "@zoonk/db";
import {
  type TeachingChangeView,
  type TutorFigureView,
  tutorFigureSchema,
} from "../teaching-change-contract";

export function toTutorFigureView(figure: TutorFigure | null): TutorFigureView | null {
  if (!figure) {
    return null;
  }

  const { content, form, id, status } = figure;
  return tutorFigureSchema.parse({ content, form, id, status });
}
export function toTeachingChangeView({
  change,
  figure,
}: {
  change: TeachingChange;
  figure: TutorFigureView | null;
}): TeachingChangeView {
  const { form, id, status } = change;

  return {
    canApply:
      !figure ||
      figure.status === "failed" ||
      (figure.status === "ready" && figure.content !== null),
    form: tutorFigureSchema.shape.form.parse(form),
    id,
    status,
  };
}
