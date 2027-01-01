import { type Course } from "@zoonk/db";
import { isCountryCode } from "@zoonk/utils/countries";
import { type CoursePathStartInput } from "../course-start-contract";
import { type GoalDraft } from "../goal-contract";
import { type CourseExam, findOnlyReading } from "./course-exam";
import { getCourseGoalKind } from "./course-goal-kind";

/** The course a start resolved to, and in which language its goal studies. */
export type ResolvedStart = {
  course: Pick<Course, "format" | "id" | "language" | "targetLanguage" | "title">;
  decision: { kind: "edition" | "same" } | { kind: "learnerLanguage"; language: string };
};

function toAnsweredDetails(input: CoursePathStartInput) {
  const answered = [
    input.targetDate !== undefined && "targetDate",
    input.level !== undefined && "level",
  ].filter(Boolean);

  return {
    ...(answered.length > 0 && { answered }),
    ...(input.level && { level: input.level }),
    ...(input.level === null && { placementRequested: true }),
  };
}

export function toCourseGoalDraft({
  course,
  decision,
  input,
}: ResolvedStart & { input: CoursePathStartInput }): GoalDraft {
  return {
    details: toAnsweredDetails(input),
    displayName: course.title,
    kind: getCourseGoalKind(course),
    language: decision.kind === "learnerLanguage" ? decision.language : course.language,
    primaryCourseId: decision.kind === "learnerLanguage" ? undefined : course.id,
    prompt: course.title,
    targetLanguage: course.targetLanguage ?? undefined,
    title: course.title,
  };
}

/**
 * The goal typing the exam makes: its plan is built from the exam's subject courses, not its page.
 * An exam with several jobs, phases or papers leaves which one for the learner to say.
 */
export function toExamGoalDraft({
  course,
  decision,
  exam,
  input,
}: ResolvedStart & { exam: CourseExam; input: CoursePathStartInput }): GoalDraft {
  return {
    contentCountry: isCountryCode(exam.country) ? exam.country : undefined,
    details: toAnsweredDetails(input),
    displayName: course.title,
    examBlueprintId: findOnlyReading(exam)?.id,
    kind: "exam",
    language: decision.kind === "learnerLanguage" ? decision.language : course.language,
    prompt: exam.name,
    targetDate: input.targetDate ?? undefined,
    title: course.title,
  };
}
