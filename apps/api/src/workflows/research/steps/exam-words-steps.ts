import { type CallWait, chooseServiceTier } from "@zoonk/ai/provider-options";
import { isUnusableOutput } from "@zoonk/ai/unusable-output";
import {
  type CourseContentWrite,
  collectCourseContentTags,
} from "@zoonk/core/cache/revalidate-course-content";
import {
  attemptExamWording,
  listExamWordLanguages,
  listOwedExamWords,
} from "@zoonk/core/library/exams/words/ensure-exam-words";
import { type ExamText } from "@zoonk/core/library/exams/words/exam-text";
import { finishFailedExamWording } from "@zoonk/core/library/exams/words/exam-wording-claim";
import { oweStoredExamPlacements } from "@zoonk/core/library/exams/words/owe-stored-exam-placements";
import { deliverCourseContent } from "../../_shared/course-content-notification";
import { type ResearchAnalytics } from "../_utils/research-analytics";

type ForExam = {
  analytics: ResearchAnalytics;
  examBlueprintId: string;
  incoming?: ExamText;
  language: string;
  wait: CallWait;
};

type ForGoal = { goalId: string; userId?: string };

async function wordExamStep(
  input: ForExam | ForGoal,
  owner: string,
): Promise<CourseContentWrite<boolean>> {
  "use step";

  if ("wait" in input) {
    const { wait, ...exam } = input;

    return collectCourseContentTags(() =>
      attemptExamWording(
        { ...exam, partNamesCanWait: wait === "learner", serviceTier: chooseServiceTier({ wait }) },
        owner,
      ),
    );
  }

  return collectCourseContentTags(() => attemptExamWording(input, owner));
}

async function finishFailedExamWordingStep(owner: string, unusable: boolean) {
  "use step";
  return finishFailedExamWording(owner, unusable);
}

export async function ensureExamWords(input: ForExam | ForGoal) {
  const owner = crypto.randomUUID();

  try {
    return await deliverCourseContent(wordExamStep(input, owner));
  } catch (error) {
    if (await finishFailedExamWordingStep(owner, isUnusableOutput(error))) {
      return false;
    }

    throw error;
  }
}

export async function listExamWordLanguagesStep(examBlueprintId: string): Promise<string[]> {
  "use step";

  return listExamWordLanguages(examBlueprintId);
}

export async function ensureGoalExamWordsStep(goalId: string, userId?: string) {
  return ensureExamWords({ goalId, userId });
}

export async function listOwedExamWordsStep(after: string | null) {
  "use step";
  return listOwedExamWords(after);
}

export async function oweStoredExamPlacementsStep(after: string | null) {
  "use step";
  return oweStoredExamPlacements(after);
}
