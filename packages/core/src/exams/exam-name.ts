import { type ExamBlueprint, type Goal } from "@zoonk/db";

/** A role, phase or paper the exam is taken for is part of its name ("ЕГЭ, Физика"). */
export function formatExamName(exam: Pick<ExamBlueprint, "name" | "role">): string {
  return exam.role ? `${exam.name}, ${exam.role}` : exam.name;
}

export function getExamName({
  blueprint,
  goal,
}: {
  blueprint: Pick<ExamBlueprint, "name" | "role"> | null | undefined;
  goal: Pick<Goal, "title">;
}): string {
  return blueprint ? formatExamName(blueprint) : goal.title;
}
