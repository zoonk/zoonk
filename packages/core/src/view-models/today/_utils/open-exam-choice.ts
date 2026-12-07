import "server-only";
import { type Goal } from "@zoonk/db";
import { type ExamChoiceView } from "../../../exams/choices/exam-choice-contract";
import { readExamPicks } from "../../../exams/choices/exam-choices";
import { loadExamChoiceViews } from "../../../exams/choices/load-exam-choices";
import { readSavedPlan } from "../../../learner/facts/saved-plan";

/** An exam goal's choice of subjects the learner hasn't made yet; null once every one is made. */
export async function loadOpenExamChoice(goal: Goal): Promise<ExamChoiceView | null> {
  if (goal.kind !== "exam" || !goal.examBlueprintId) {
    return null;
  }

  const saved = await readSavedPlan(goal.userId, goal.id);

  const choices = await loadExamChoiceViews({
    examBlueprintId: goal.examBlueprintId,
    picks: readExamPicks(saved?.settings),
  });

  return choices.find((choice) => choice.subjects.length === 0) ?? null;
}
