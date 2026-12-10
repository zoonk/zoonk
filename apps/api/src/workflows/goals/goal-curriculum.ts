import { buildsBoundedPath } from "@zoonk/ai/tasks/curriculum/_utils/bounded-path";
import { type GoalRebuildFollowUp } from "@zoonk/core/goals/goal-rebuild-follow-up";
import { needsMemberCheck } from "@zoonk/core/library/curriculum/add-member-skills";
import {
  pinGraphToCourse,
  toStartedCourseIds,
} from "@zoonk/core/library/curriculum/course-start-graph";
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
import { chunk } from "@zoonk/utils/chunk";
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
import { findGoalCourses } from "./goal-courses";
import { type BuiltGraph, buildGraph } from "./goal-graph";
import { startOutlines } from "./goal-outlines";
import { preparePlanPlacement } from "./goal-placement-items";
import { type GoalRunContext, type SavedSlice } from "./goal-run-context";
import { setUpPlan } from "./plan-setup";
import {
  linkSkillPrerequisitesStep,
  saveExamSkillGraphStep,
  saveGoalSkillsStep,
} from "./steps/goal-curriculum-steps";
import { readPlanFirstSkillStep } from "./steps/goal-lookahead-steps";
import { createGoalPlanStep, linkGoalCourseEditionStep } from "./steps/goal-plan-steps";
import { goalProgressStep } from "./steps/goal-progress-step";
import { claimLanguageGraphStep, reuseCurriculumStep } from "./steps/stored-plan-steps";

/** Skills go to the Library in slices, so every step stays short and retries alone. */
const SKILL_SLICE = 12;

export function toSlices<T>(items: readonly T[]): T[][] {
  return chunk(items, SKILL_SLICE);
}

export type BuiltCurriculum = BuiltGraph & {
  courseIdsByKey: Record<string, string>;
  idsByKey: Record<string, string>;
};

function pinStartedCourse({
  built,
  startedCourse,
}: {
  built: BuiltGraph;
  startedCourse: GoalCurriculumInputs["startedCourse"];
}): BuiltGraph {
  return startedCourse
    ? { ...built, graph: pinGraphToCourse({ course: startedCourse, graph: built.graph }) }
    : built;
}

type SavedCurriculum = Pick<BuiltCurriculum, "courseIdsByKey" | "idsByKey">;

async function saveCurriculum({
  courseIds,
  graph,
  slices,
}: {
  courseIds: Promise<Record<string, string>>;
  graph: BuiltGraph["graph"];
  slices: SavedSlice[];
}): Promise<SavedCurriculum> {
  const [saved, courseIdsByKey] = await Promise.all([Promise.all(slices), courseIds]);
  const idsByKey = Object.fromEntries(saved.flatMap((slice) => Object.entries(slice)));
  await linkSkillPrerequisitesStep({ idsByKey, skills: graph.skills });

  return { courseIdsByKey, idsByKey };
}

async function createPlanAndOutlines({
  built,
  context,
  followUp,
  inputs,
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
    membersChecked: built.membersChecked ?? !needsMemberCheck(inputs),
    platform: context.analytics.platform ?? null,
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

  const [firstSkillId, preparation] = await Promise.all([
    readPlanFirstSkillStep(goalId),
    listGoalPreparationStep({ goalId, userId: inputs.goal.userId }),
  ]);

  const near = keepNearCourseBands({
    nearSkillIds: new Set([
      ...preparation.standInSkillIds,
      ...(firstSkillId ? [firstSkillId] : []),
    ]),
    needs: groupGoalCourseBands({ graph, idsByKey }),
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

type SavingCurriculum = { saved: Promise<SavedCurriculum> };

function saveBuiltGraph({
  built,
  context,
  inputs,
  scope,
}: {
  built: BuiltGraph;
  context: GoalRunContext;
  inputs: GoalCurriculumInputs;
  scope: CurriculumScope;
}): SavingCurriculum {
  const { goal, startedCourse } = inputs;
  const { graph, provenance, savedSkillIds = {} } = built;

  const toSave = [...graph.skills, ...(graph.extraSkills ?? [])].filter(
    (skill) => !savedSkillIds[skill.key],
  );

  const slices = [
    ...toSlices(toSave).map((skills) =>
      saveGoalSkillsStep({ courses: graph.courses, ...context, provenance, scope, skills }),
    ),
    Promise.resolve(savedSkillIds),
  ];

  const courseIds = startedCourse
    ? Promise.resolve(toStartedCourseIds({ course: startedCourse, graph }))
    : findGoalCourses({
        ...context,
        courses: orderGoalCourses(graph),
        examCourseStart: inputs.sourceCourse?.format === "exam",
        goal,
        product: inputs.product,
        provenance,
        resolved: built.courseIdsByKey,
        scope,
      });

  return { saved: saveCurriculum({ courseIds, graph, slices }) };
}

type PreparedCurriculum = SavingCurriculum & { built: BuiltGraph; reused: boolean };

function toReused(curriculum: BuiltCurriculum): PreparedCurriculum {
  return { built: curriculum, reused: true, saved: Promise.resolve(curriculum) };
}

async function prepareCurriculum({
  context,
  inputs,
  opening,
  rebuild,
  researchId,
  scope,
}: {
  context: GoalRunContext;
  inputs: GoalCurriculumInputs;
  opening: Promise<GoalOpeningSkill | null>;
  rebuild: boolean;
  researchId?: string | null;
  scope: CurriculumScope;
}): Promise<PreparedCurriculum> {
  const reused = rebuild ? null : await reuseCurriculumStep({ inputs, scope });

  if (reused) {
    await goalProgressStep({ entityId: inputs.goal.id, status: "started", step: "saveSkills" });
    return toReused(reused);
  }

  const built = pinStartedCourse({
    built: await buildGraph({ context, inputs, opening, researchId, scope }),
    startedCourse: inputs.startedCourse,
  });

  await goalProgressStep({ entityId: inputs.goal.id, status: "started", step: "saveSkills" });

  const saving = saveBuiltGraph({ built, context, inputs, scope });
  const { courseIdsByKey, idsByKey } = await saving.saved;

  // Claimed before the plan, so learners who answered the same at once plan from one graph.
  const kept = await claimLanguageGraphStep({
    courseIdsByKey,
    graph: built.graph,
    idsByKey,
    inputs,
    provenance: built.provenance,
    scope,
  });

  return kept ? toReused(kept) : { built, reused: false, ...saving };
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
  rebuild: boolean;
  replacementOpening?: Promise<AudienceOpening>;
  researchId?: string | null;
  scope: CurriculumScope;
}): Promise<BuiltCurriculum> {
  const goalId = inputs.goal.id;

  const { built, reused, saved } = await prepareCurriculum({
    context,
    inputs,
    opening: opening ?? Promise.resolve(null),
    rebuild,
    researchId,
    scope,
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
