import { type z } from "zod";
import { type Stage, type curriculumChoiceSchema } from "./place-schema";
import { ruleFor } from "./rule-for";

type CurriculumChoice = z.infer<typeof curriculumChoiceSchema>;

/** The framework a class follows on a day. One that names the subject wins over one for them all. */
export function findCurriculum({
  day,
  grade,
  place,
  subject,
}: {
  day: string;
  grade: string;
  place: { curricula: CurriculumChoice[]; stages: Stage[] };
  subject: string;
}): string | null {
  const current = place.curricula.filter(
    ({ from, subjects, to }) =>
      (!subjects || subjects.includes(subject)) && (!from || from <= day) && (!to || day <= to),
  );

  const named = current.filter(({ subjects }) => subjects);
  const rules = [...named, ...current.filter(({ subjects }) => !subjects)];

  return ruleFor({ grade, rules, stages: place.stages })?.framework ?? null;
}
