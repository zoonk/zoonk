import { type Course } from "@zoonk/db";
import { isCountryCode } from "@zoonk/utils/countries";
import { formatExamName } from "../../exams/exam-name";
import { type ExamEntry } from "../../library/exams/exam-entries";
import { type ExamWithEntries } from "../../library/exams/load-exam-entries";
import { type CoursePathStartInput } from "../course-start-contract";
import { type GoalDraft } from "../goal-contract";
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
 * With no `entry`, the learner has yet to say which of its jobs, phases or papers is theirs.
 */
export function toExamGoalDraft({
  course,
  decision,
  entry,
  exam,
  input,
}: ResolvedStart & {
  entry: ExamEntry | null;
  exam: ExamWithEntries;
  input: CoursePathStartInput;
}): GoalDraft {
  const role = entry && entry.name !== exam.name ? entry.name : null;
  const title = formatExamName({ name: course.title, role });

  return {
    contentCountry: isCountryCode(exam.country) ? exam.country : undefined,
    details: toAnsweredDetails(input),
    displayName: title,
    examBlueprintId: entry?.reading.id,
    kind: "exam",
    language: decision.kind === "learnerLanguage" ? decision.language : course.language,
    prompt: formatExamName({ name: exam.name, role }),
    targetDate: input.targetDate ?? undefined,
    title,
  };
}
