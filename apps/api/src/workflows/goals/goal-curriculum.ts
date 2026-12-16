import { buildsBoundedPath } from "@zoonk/ai/tasks/curriculum/_utils/bounded-path";
import { type GoalRebuildFollowUp } from "@zoonk/core/goals/goal-rebuild-follow-up";
import { type CurriculumScope } from "@zoonk/core/library/curriculum/curriculum-scope";
import {
  groupGoalCourseBands,
  keepNearCourseBands,
  orderGoalCourses,
  toGoalCourses,
} from "@zoonk/core/library/curriculum/goal-course-bands";
import { type GoalCurriculumInputs } from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import {
  type AudienceOpening,
  type GoalOpeningSkill,
} from "@zoonk/core/library/curriculum/opening-graph";
import { deliverCourseContent } from "../_shared/course-content-notification";
import { retryPlanConflicts } from "../_shared/plan-conflict-retry";
import { startOnce } from "../_shared/run-token";
import { getSkillLevelsToken, skillLevelsWorkflow } from "../language/skill-levels-workflow";
import {
  getGoalConnectionsToken,
  goalConnectionsWorkflow,
} from "../plans/goal-connections-workflow";
import { updateCoursesBehind } from "../products/product-releases";
import { listGoalPreparationStep } from "../sessions/steps/session-preparation-steps";
import { isBuiltBeforeResearch } from "./goal-content-inputs";
import { type BuiltGraph } from "./goal-graph";
import { startOutlines } from "./goal-outlines";
import { preparePlanPlacement } from "./goal-placement-items";
import { type GoalRunContext } from "./goal-run-context";
import { setUpPlan } from "./plan-setup";
import { type SavedCurriculum, openPrepared, prepareCurriculum } from "./prepared-curriculum";
import { readSkillLevelsStep, saveExamSkillGraphStep } from "./steps/goal-curriculum-steps";
import { readPlanFirstSkillStep } from "./steps/goal-lookahead-steps";
import { createGoalPlanStep, linkGoalCourseEditionStep } from "./steps/goal-plan-steps";
import { goalProgressStep } from "./steps/goal-progress-step";

export type BuiltCurriculum = BuiltGraph & {
  courseIdsByKey: Record<string, string>;
  idsByKey: Record<string, string>;
};

async function createPlanAndOutlines({
  built,
  context,
  followUp,
  inputs,
  primaryCourseId,
  replacementOpening,
  reused,
  saved,
  scope,
  waitsForNotice,
}: {
  built: BuiltGraph;
  context: GoalRunContext;
  followUp?: GoalRebuildFollowUp;
  inputs: GoalCurriculumInputs;
  /** The goal's main course when it isn't its first skill's. */
  primaryCourseId?: string;
  replacementOpening?: Promise<AudienceOpening>;
  reused: boolean;
  saved: Promise<SavedCurriculum>;
  scope: CurriculumScope;
  waitsForNotice: boolean;
}): Promise<SavedCurriculum> {
  const { graph, provenance } = built;
  const goalId = inputs.goal.id;
  const [{ courseIdsByKey, idsByKey }, opening] = await Promise.all([saved, replacementOpening]);
  const initialCourseStart = Boolean(inputs.sourceCourse && !inputs.hasPlanGraph && !followUp);

  const setupTasks = await retryPlanConflicts(createGoalPlanStep, {
    courseIdsByKey,
    followUp,
    goalId,
    graph,
    idsByKey,
    initialCourseStart,
    platform: context.analytics.platform ?? null,
    primaryCourseId,
    provenance,
    replacementOpening: opening,
    waitsForNotice,
  });

  const [primary] = orderGoalCourses(graph);
  const editionId = primary && courseIdsByKey[primary.key];

  if (initialCourseStart && editionId) {
    await deliverCourseContent(linkGoalCourseEditionStep(editionId));
  }

  if (!reused) {
    await saveExamSkillGraphStep({ courseIdsByKey, graph, idsByKey, inputs, provenance, scope });
  }

  await setUpPlan({ goalId, tasks: setupTasks });

  await goalProgressStep({ entityId: goalId, status: "completed", step: "createPlan" });

  const [firstSkillId, preparation, levels] = await Promise.all([
    readPlanFirstSkillStep(goalId),
    listGoalPreparationStep({ goalId, userId: inputs.goal.userId }),
    readSkillLevelsStep(Object.values(idsByKey)),
  ]);

  const near = keepNearCourseBands({
    nearSkillIds: new Set([
      ...preparation.standInSkillIds,
      ...(firstSkillId ? [firstSkillId] : []),
    ]),
    needs: groupGoalCourseBands({ graph, idsByKey, levels }),
  });

  const courses = toGoalCourses({
    courseIdsByKey,
    graph,
    idsByKey,
    needs: near,
    scope,
    withToolChapters: inputs.usesTools,
  });

  await startOutlines({ context, courses, firstSkillId, forGuest: inputs.isGuest });

  await goalProgressStep({ entityId: goalId, status: "started", step: "outlineCourses" });

  return { courseIdsByKey, idsByKey };
}

/**
 * After the plan commits, so the goal already follows its courses when the update checks for a
 * learner. The goal doesn't wait for it.
 */
export async function buildCurriculum({
  context,
  followUp,
  inputs,
  opening,
  readOwnOpening,
  rebuild,
  replacementOpening,
  researchId,
  scope,
}: {
  context: GoalRunContext;
  followUp?: GoalRebuildFollowUp;
  inputs: GoalCurriculumInputs;
  /** The learner's first skill, which the graph reads and starts with. */
  opening?: Promise<GoalOpeningSkill | null>;
  /** The learner's first skill of a graph other learners share, which only their plan starts with. */
  readOwnOpening?: () => Promise<GoalOpeningSkill | null>;
  rebuild: boolean;
  replacementOpening?: Promise<AudienceOpening>;
  researchId?: string | null;
  scope: CurriculumScope;
}): Promise<BuiltCurriculum> {
  const goalId = inputs.goal.id;

  const { built, primaryCourseId, reused, saved } = await openPrepared({
    prepared: await prepareCurriculum({
      context,
      inputs,
      opening: opening ?? Promise.resolve(null),
      rebuild,
      researchId,
      scope,
    }),
    readOwnOpening,
  });

  // A language graph's new skills get their levels; a failed start leaves them to the daily sweep.
  if (!reused && inputs.goal.kind === "language") {
    const { idsByKey } = await saved;

    // oxlint-disable-next-line zoonk/no-silent-catch -- The daily sweep tags the levels of skills a failed start left.
    await Promise.allSettled([
      startOnce(
        skillLevelsWorkflow,
        [{ analytics: context.analytics, skillIds: Object.values(idsByKey), wait: "soon" }],
        getSkillLevelsToken(context.workflowRunId),
      ),
    ]);
  }

  const waitsForNotice = !rebuild && isBuiltBeforeResearch({ inputs, researchId });

  const written = await createPlanAndOutlines({
    built,
    context,
    followUp,
    inputs,
    primaryCourseId,
    replacementOpening,
    reused,
    saved,
    scope,
    waitsForNotice,
  });

  await updateCoursesBehind([...new Set(Object.values(written.courseIdsByKey))]);

  // A narrow goal's sentences on why it needs each skill; a failed start leaves them to the sweep.
  if (buildsBoundedPath({ ...inputs.graphPrompt, hasMaterial: inputs.hasMaterial })) {
    const generalGoal = scope.ownerId ? null : scope.generalGoal;

    // oxlint-disable-next-line zoonk/no-silent-catch -- The daily sweep writes the connections a failed start left owed.
    await Promise.allSettled([
      startOnce(
        goalConnectionsWorkflow,
        [{ analytics: context.analytics, generalGoal, goalId }],
        getGoalConnectionsToken(goalId),
      ),
    ]);
  }

  // Placement invalidates plan inputs, so it starts only after the plan commits.
  await preparePlanPlacement({
    context,
    goalId,
    rebuild,
    waitsForNotice: waitsForNotice && inputs.goal.kind === "exam",
  });

  return { ...built, ...written };
}
