import { type Goal } from "@zoonk/db";
import { type ExamReading } from "../library/exams/exam-reading";

/** A role, phase or paper the exam is taken for is part of its name ("ЕГЭ, Физика"). */
export function formatExamName(exam: Pick<ExamReading, "name" | "role">): string {
  return exam.role ? `${exam.name}, ${exam.role}` : exam.name;
}

export function getExamName({
  blueprint,
  goal,
}: {
  blueprint: Pick<ExamReading, "name" | "role"> | null | undefined;
  goal: Pick<Goal, "title">;
}): string {
  return blueprint ? formatExamName(blueprint) : goal.title;
}
