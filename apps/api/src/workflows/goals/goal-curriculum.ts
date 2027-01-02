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
import { isPrivateScope } from "@zoonk/core/library/private-to";
import { deliverCourseContent } from "../_shared/course-content-notification";
import { retryPlanConflicts } from "../_shared/plan-conflict-retry";
import { startOnce, waitForRun } from "../_shared/run-token";
import { getSkillLevelsToken, skillLevelsWorkflow } from "../language/skill-levels-workflow";
import {
  getGoalConnectionsToken,
  goalConnectionsWorkflow,
} from "../plans/goal-connections-workflow";
import { fitPlanTopics } from "../plans/topic-lessons";
import { updateCoursesBehind } from "../products/product-releases";
import { isBuiltBeforeResearch } from "./goal-content-inputs";
import { type BuiltGraph } from "./goal-graph";
import { startOutlines } from "./goal-outlines";
import { preparePlanPlacement } from "./goal-placement-items";
import { type GoalRunContext } from "./goal-run-context";
import { setUpPlan } from "./plan-setup";
import { type SavedCurriculum, openPrepared, prepareCurriculum } from "./prepared-curriculum";
import {
  readSkillLevelsStep,
  saveExamSkillGraphStep,
  startsInsideBandStep,
} from "./steps/goal-curriculum-steps";
import { listStandInSkillsStep, readPlanFirstSkillStep } from "./steps/goal-lookahead-steps";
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
  primaryCourseId?: string;
  replacementOpening?: Promise<AudienceOpening>;
  reused: boolean;
  saved: SavedCurriculum;
  scope: CurriculumScope;
  waitsForNotice: boolean;
}): Promise<SavedCurriculum> {
  const { graph, provenance } = built;
  const goalId = inputs.goal.id;
  const { courseIdsByKey, idsByKey } = saved;
  const opening = await replacementOpening;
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

  await setUpPlan({
    goalId,
    // A focus names the plan's own topics, which the notice's reading is about to settle.
    tasks: waitsForNotice ? setupTasks.filter((task) => task !== "focus") : setupTasks,
  });

  // Before the learner first sees the plan, so a topic with too many lessons shows the right ones.
  await fitPlanTopics({ analytics: context.analytics, goalId, wait: "learner" });

  await goalProgressStep({ entityId: goalId, status: "completed", step: "createPlan" });

  const [firstSkillId, standInSkillIds, levels] = await Promise.all([
    readPlanFirstSkillStep(goalId),
    listStandInSkillsStep(goalId),
    readSkillLevelsStep(Object.values(idsByKey)),
  ]);

  const nearSkillIds = new Set([...standInSkillIds, ...(firstSkillId ? [firstSkillId] : [])]);

  const near = keepNearCourseBands({
    nearSkillIds,
    needs: groupGoalCourseBands({ goal: inputs.goal, graph, idsByKey, levels, nearSkillIds }),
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
 * A language graph's new skills get their levels. The plan of a learner who starts inside a band
 * waits for them, since they say where; a failed start leaves them to the daily sweep.
 */
async function tagNewSkills({
  context,
  goalId,
  skillIds,
}: {
  context: GoalRunContext;
  goalId: string;
  skillIds: string[];
}): Promise<void> {
  const waits = await startsInsideBandStep(goalId);

  const tagging = startOnce(
    skillLevelsWorkflow,
    [{ analytics: context.analytics, skillIds, wait: waits ? "learner" : "soon" }],
    getSkillLevelsToken(context.workflowRunId),
  );

  // oxlint-disable-next-line zoonk/no-silent-catch -- The daily sweep tags the levels of skills a failed start left.
  await Promise.allSettled([waits ? tagging.then((runId) => waitForRun(runId, "1s")) : tagging]);
}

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

  if (!reused && inputs.goal.kind === "language") {
    await tagNewSkills({ context, goalId, skillIds: Object.values(saved.idsByKey) });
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

  // After the plan commits: the update skips a course no goal follows yet.
  await updateCoursesBehind([...new Set(Object.values(written.courseIdsByKey))]);

  // A narrow goal's sentences on why it needs each skill; a failed start leaves them to the sweep.
  if (buildsBoundedPath({ ...inputs.graphPrompt, hasMaterial: inputs.hasMaterial })) {
    const generalGoal = isPrivateScope(scope) ? null : scope.generalGoal;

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
  await preparePlanPlacement({ context, goalId, rebuild, waitsForNotice });

  return { ...built, ...written };
}
