import "server-only";
import { readOwnExamPrep } from "../../entitlements/_utils/own-exam-prep";
import { getSpeakingMockExam } from "../../exams/language-exam";
import { readGoalDetails } from "../../language/_utils/language-goal";
import { areLiveCallsAvailable } from "../../language/conversations/_utils/live-call-providers";
import { loadSpeakingPaper } from "../../language/exam-speaking/_utils/exam-speaking-setup";
import {
  getTargetLevel,
  loadLanguageSkillLevels,
} from "../../language/levels/language-skill-levels";
import { inLearnerScript } from "../../language/reading-script/_utils/learner-script";
import { loadDoneUnitIds } from "../../language/units/can-do-events";
import { type LanguageUnit, findCurrentUnit } from "../../language/units/language-units";
import { toIsoDate } from "../../plans/path/plan-date";
import { loadLanguageGoalContext } from "./_utils/language-goal-context";
import { readPlanLevel } from "./_utils/plan-level";
import { type LanguageProgressView } from "./language-view-contract";

const DONE_UNITS_SHOWN = 2;

export type LanguageProgressViewResult =
  | { progress: LanguageProgressView; status: "ready" }
  | { status: "noGoal" | "notFound" | "notLanguage" | "unauthorized" };

type UnitProgress = { doneIds: ReadonlySet<string>; units: readonly LanguageUnit[] };

function getCanDo({ doneIds, units }: UnitProgress) {
  const current = findCurrentUnit({ doneIds, units });
  const ahead = current && !doneIds.has(current.chapterId) ? current : null;
  const done = units.filter((unit) => doneIds.has(unit.chapterId)).slice(-DONE_UNITS_SHOWN);

  return [
    ...done.flatMap((unit) =>
      unit.objectives.map((text) => ({ done: true, text, unitTitle: unit.title })),
    ),
    ...(ahead?.objectives.map((text) => ({ done: false, text, unitTitle: ahead.title })) ?? []),
  ];
}

/** Requires an owned language goal, defaulting to the active goal. */
export async function getLanguageProgressView(
  input: { goalId?: string } = {},
): Promise<LanguageProgressViewResult> {
  "use cache: private";

  const loaded = await loadLanguageGoalContext(input.goalId);

  if (loaded.status !== "ready") {
    return loaded;
  }

  const { goal, units, userId } = loaded.context;
  const details = readGoalDetails(goal);
  const target = getTargetLevel(details);

  const [level, levels, doneIds, examPrep] = await Promise.all([
    readPlanLevel({ goalId: goal.id, target, userId }),
    loadLanguageSkillLevels({ details, language: goal.targetLanguage, userId }),
    loadDoneUnitIds({ units, userId }),
    readOwnExamPrep(),
  ]);

  // An exam's speaking tasks come with Plus, like its mocks: free learners see them locked.
  const speaking = await loadSpeakingPaper({
    access: examPrep?.includesMockExams ? "open" : "plusRequired",
    goal,
  });

  const result: LanguageProgressViewResult = {
    progress: {
      canDo: getCanDo({ doneIds, units }),
      goal: {
        displayName: goal.displayName,
        id: goal.id,
        targetDate: goal.targetDate ? toIsoDate(goal.targetDate) : null,
        targetLanguage: goal.targetLanguage,
        title: goal.title,
      },
      level,
      levels,
      speaking,
      speakingMock: getSpeakingMockExam(goal),
      speakingMockPaused: getSpeakingMockExam(goal) !== null && !areLiveCallsAvailable(),
      target,
    },
    status: "ready",
  };

  return inLearnerScript(result, {
    language: goal.targetLanguage,
    learnerText: ["displayName"],
    userId,
  });
}
