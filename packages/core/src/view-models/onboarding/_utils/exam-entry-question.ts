import { type Goal } from "@zoonk/db";
import "server-only";
import { isJsonObject } from "@zoonk/utils/json";
import { type ExamChoiceView } from "../../../exams/choices/exam-choice-contract";
import { legacyLeftOut } from "../../../exams/choices/exam-choice-views";
import { type ExamPicks, isSamePick } from "../../../exams/choices/exam-choices";
import { loadAskedExam } from "../../../library/exams/asked-exam-entry";
import { type ExamEntry } from "../../../library/exams/exam-entries";
import { readExamJob } from "../../../library/exams/exam-job";
import { type ExamWithEntries, loadExamEntries } from "../../../library/exams/load-exam-entries";
import { getAnsweredQuestions, isJobExam } from "../onboarding-steps";

export type EntryGoal = Pick<
  Goal,
  "details" | "examBlueprintId" | "examId" | "kind" | "language" | "planRevealedAt"
>;

type EntryQuestion = {
  exam: ExamWithEntries;
  /** The one the goal is on; null until the learner says. */
  taken: ExamEntry | null;
};

function readDetails({ details }: Pick<Goal, "details">): Record<string, unknown> {
  return isJsonObject(details) ? details : {};
}

/**
 * Which of the exam's jobs, phases or papers is the learner's, for the exam choice's screen. One they
 * picked there is still listed, beside its own choices, so they can change it. Null when that screen
 * doesn't ask it, such as after a start from a job's button.
 */
export async function loadEntryQuestion({
  goal,
  picks,
}: {
  goal: EntryGoal;
  picks: ExamPicks;
}): Promise<EntryQuestion | null> {
  const asked = await loadAskedExam(goal);

  if (asked) {
    return { exam: asked, taken: null };
  }

  const { examBlueprintId, examId, kind, language, planRevealedAt } = goal;
  const details = readDetails(goal);

  const wasAsked = details.entryAsked === true && !isJobExam({ details, kind });

  if (!wasAsked || !examId || !examBlueprintId || planRevealedAt) {
    return null;
  }

  const exam = await loadExamEntries({ examId, language, linkedBlueprintId: examBlueprintId });

  if (!exam || exam.readings.length < 2) {
    return null;
  }

  const taken = exam.entries.find(
    ({ pick, reading }) =>
      reading.id === examBlueprintId &&
      (!pick || picks.examChoices.some((choice) => isSamePick(choice, pick))),
  );

  return { exam, taken: taken ?? null };
}

export function toEntryChoiceView({ exam, taken }: EntryQuestion): ExamChoiceView {
  return {
    group: exam.name,
    leftOut: legacyLeftOut(exam.name),
    options: exam.entries.map(({ name }) => ({ fixedPick: null, name, shortName: null })),
    replacesOthers: true,
    required: true,
    subjects: taken ? [taken.name] : [],
    take: 1,
  };
}

/** The exam's jobs, for the position's question to list: none while nobody read a notice for one. */
export async function listExamJobs(goal: EntryGoal): Promise<string[]> {
  const { examBlueprintId, examId, kind, language } = goal;
  const details = readDetails(goal);

  const isAsked =
    isJobExam({ details, kind }) &&
    (readExamJob(goal) === null || getAnsweredQuestions(details).includes("target"));

  const exam =
    isAsked && examId
      ? await loadExamEntries({ examId, language, linkedBlueprintId: examBlueprintId })
      : null;

  return (exam?.entries ?? []).flatMap(({ name, pick, reading }) =>
    pick || reading.role ? [name] : [],
  );
}
