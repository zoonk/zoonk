import { startLevelTestBank } from "@/lib/level-test-bank";
import { startListeningSets } from "@/lib/listening-sets";
import { type GoalCurriculumInputs } from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import { asGoalLearner } from "../_shared/as-goal-learner";
import { settle } from "../_shared/workflow-report";
import { writeAlphabetLesson } from "../language/alphabet-lesson";
import { type LikelyLessons, startLikelyLessons } from "./goal-lookahead";
import { type GoalRunContext } from "./goal-run-context";
import {
  pickExamFormatSkillsStep,
  prepareSkillExamFormatItems,
} from "./steps/exam-format-items-step";
import {
  listGoalFieldItemTargetsStep,
  prepareSkillFieldItems,
  readGoalField,
} from "./steps/field-items-steps";
import { pickItemSetTargetsStep, prepareItemSet } from "./steps/item-set-step";
import { importPastQuestionsStep, listPastQuestionPapersStep } from "./steps/past-questions-step";
import { loadStatuteDrillTargetsStep, prepareLawDrills } from "./steps/statute-drills-step";

async function prepareFieldItems({
  context,
  inputs,
}: {
  context: GoalRunContext;
  inputs: GoalCurriculumInputs;
}) {
  const goalId = inputs.goal.id;
  const field = inputs.isGuest ? null : await readGoalField({ ...context, goalId });

  if (!field) {
    return;
  }

  const targets = await listGoalFieldItemTargetsStep({ field, goalId });
  // oxlint-disable-next-line zoonk/no-silent-catch -- A head start: session preparation prepares the field items again before each session.
  await Promise.allSettled(targets.map((target) => prepareSkillFieldItems({ ...context, target })));
}

async function prepareExamFormatItems({
  context,
  inputs,
}: {
  context: GoalRunContext;
  inputs: GoalCurriculumInputs;
}) {
  const picks = inputs.isGuest ? [] : await pickExamFormatSkillsStep(inputs.goal.id);

  await settle(
    "examFormatItems",
    picks.map((pick) => prepareSkillExamFormatItems({ ...context, pick })),
  );
}

async function prepareItemSets({
  context,
  inputs,
}: {
  context: GoalRunContext;
  inputs: GoalCurriculumInputs;
}) {
  const targets = inputs.isGuest ? [] : await pickItemSetTargetsStep(inputs.goal.id);

  await settle(
    "itemSets",
    targets.map((target) => prepareItemSet({ ...context, target })),
  );
}

async function prepareStatuteDrills({
  context,
  goalId,
}: {
  context: GoalRunContext;
  goalId: string;
}) {
  const targets = await loadStatuteDrillTargetsStep(goalId);

  await settle(
    "statuteDrills",
    targets.map((target) => prepareLawDrills({ ...context, target })),
  );
}

async function preparePastQuestions({
  context,
  goalId,
}: {
  context: GoalRunContext;
  goalId: string;
}) {
  const papers = await listPastQuestionPapersStep(goalId);

  await settle(
    "pastQuestions",
    papers.map((target) => importPastQuestionsStep({ ...context, target })),
  );
}

async function prepareAlphabetLesson({
  context,
  goal,
}: {
  context: GoalRunContext;
  goal: GoalCurriculumInputs["goal"];
}) {
  const { targetLanguage } = goal;

  if (goal.kind !== "language" || !targetLanguage) {
    return;
  }

  const write = (userId: string) =>
    writeAlphabetLesson({ ...context, learnerLanguage: goal.language, targetLanguage, userId });

  await settle("alphabetLesson", [
    asGoalLearner({
      again: write,
      goalId: goal.id,
      run: () => write(goal.userId),
      userId: goal.userId,
    }),
  ]);
}

export async function startPairLevelTest({
  context,
  goal,
}: {
  context: GoalRunContext;
  goal: GoalCurriculumInputs["goal"];
}) {
  const { targetLanguage } = goal;

  if (goal.kind !== "language" || !targetLanguage) {
    return;
  }

  // oxlint-disable-next-line zoonk/no-silent-catch -- A head start: the learner's level test starts its bank again when they open it.
  await Promise.allSettled([
    startLevelTestBank({
      analytics: context.analytics,
      pair: { language: goal.language, targetLanguage },
    }),
  ]);
}

async function prepareListeningSets({
  context,
  inputs,
}: {
  context: GoalRunContext;
  inputs: GoalCurriculumInputs;
}) {
  const { goal } = inputs;

  if (inputs.isGuest || goal.kind !== "exam" || !goal.targetLanguage) {
    return;
  }

  // oxlint-disable-next-line zoonk/no-silent-catch -- A head start: session preparation starts the listening sets again.
  await Promise.allSettled([
    startListeningSets({ analytics: context.analytics, goalId: goal.id, wait: "later" }),
  ]);
}

const NO_LESSONS: LikelyLessons = { firstLesson: Promise.resolve(), started: [] };

export function prepareAhead({
  context,
  inputs,
  opened,
  rebuild,
  reportedLessonId,
}: {
  context: GoalRunContext;
  inputs: GoalCurriculumInputs;
  /** The plan's first lesson is told about only once this settles; at once without it. */
  opened?: Promise<unknown>;
  rebuild: boolean;
  reportedLessonId: string | null;
}) {
  const goalId = inputs.goal.id;

  return Promise.all([
    rebuild ? NO_LESSONS : startLikelyLessons({ context, inputs, opened, reportedLessonId }),
    rebuild ? null : prepareFieldItems({ context, inputs }),
    prepareExamFormatItems({ context, inputs }),
    prepareItemSets({ context, inputs }),
    preparePastQuestions({ context, goalId }),
    prepareStatuteDrills({ context, goalId }),
    prepareListeningSets({ context, inputs }),
    rebuild ? null : prepareAlphabetLesson({ context, goal: inputs.goal }),
  ]);
}
