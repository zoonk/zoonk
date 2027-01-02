import { type CurriculumScope } from "@zoonk/core/library/curriculum/curriculum-scope";
import { type GoalCurriculumInputs } from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import { toContentAnalytics } from "@zoonk/core/library/generation/content-analytics";
import { trackGenerationFailedStep } from "../_shared/generation-failed-step";
import { retryPlanConflicts } from "../_shared/plan-conflict-retry";
import { settle } from "../_shared/workflow-report";
import { fitPlanTopics } from "../plans/topic-lessons";
import { mergeAddedTwins, saveAddedSkills } from "./goal-added-skills";
import { isBuiltBeforeResearch, loadResearchedInputs } from "./goal-content-inputs";
import { findGoalCourses } from "./goal-courses";
import { type BuiltCurriculum } from "./goal-curriculum";
import { outlinePlanAhead } from "./goal-outlines";
import { type GoalRunContext } from "./goal-run-context";
import { preparePlacementItems } from "./placement-items";
import { setUpOwed } from "./plan-setup";
import { reconcileNoticeGraph } from "./reconcile-notice-graph";
import {
  checkGraphCoverageStep,
  pruneNoticeGraphStep,
  saveExamSkillGraphStep,
} from "./steps/goal-curriculum-steps";
import { followNoticeStep } from "./steps/goal-plan-steps";
import { prepareGoalNoticeParamsStep } from "./steps/notice-graph-steps";
import {
  applyNoticeGraphStep,
  claimNoticeLandingStep,
  endNoticeWaitStep,
  proposeNoticeChangeStep,
} from "./steps/notice-steps";
import { nameTopicSkills } from "./topic-skill-names";

type Reference = GoalCurriculumInputs["references"][number];

type ReconcileInput = {
  context: GoalRunContext;
  curriculum: BuiltCurriculum;
  inputs: GoalCurriculumInputs;
  researchId?: string | null;
  scope: CurriculumScope;
};

function isKnownReference({ known, reference }: { known: Reference[]; reference: Reference }) {
  return known.some((item) => item.title === reference.title && item.text === reference.text);
}

function listResearchedReferences({
  after,
  before,
}: {
  after: GoalCurriculumInputs;
  before: GoalCurriculumInputs;
}): Reference[] {
  const blueprint = after.blueprintReference;
  const isNewBlueprint = blueprint !== null && blueprint.text !== before.blueprintReference?.text;

  const linked = after.references.filter(
    (reference) => !isKnownReference({ known: before.references, reference }),
  );

  return isNewBlueprint ? [blueprint, ...linked] : linked;
}

function keepExamGraph({
  courseIdsByKey,
  curriculum,
  graph,
  idsByKey,
  researched,
  scope,
}: {
  courseIdsByKey: Record<string, string>;
  curriculum: BuiltCurriculum;
  graph: BuiltCurriculum["graph"];
  idsByKey: Record<string, string>;
  researched: GoalCurriculumInputs;
  scope: CurriculumScope;
}): Promise<void> {
  return saveExamSkillGraphStep({
    courseIdsByKey,
    graph,
    idsByKey,
    inputs: researched,
    previous: curriculum,
    provenance: curriculum.provenance,
    scope,
  });
}

/** Before the wait ends, so the learner's first look at the plan has all of its setup. */
async function finishSetup(goalId: string): Promise<boolean> {
  const [setup] = await settle("planSetup", [setUpOwed(goalId)]);
  return setup.status === "fulfilled" && setup.value;
}

/** Once the step gives up, the wait runs out by itself. */
function endNoticeWait(goalId: string): Promise<unknown> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- The wait runs out by itself.
  return endNoticeWaitStep(goalId).catch(() => null);
}

/**
 * A step that gives up counts as missed, so the reading lands as a change the learner can see.
 */
function claimNoticeLanding(goalId: string): Promise<boolean> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- Counted as missed, so the reading still lands as a change the learner sees.
  return claimNoticeLandingStep(goalId).catch(() => false);
}

async function checkResearchedGraph({
  context,
  curriculum,
  references,
  researched,
  scope,
}: Pick<ReconcileInput, "context" | "curriculum" | "scope"> & {
  references: Reference[];
  researched: GoalCurriculumInputs;
}) {
  const { graph } = curriculum;

  if (references.length === 0) {
    return { changed: false, graph, provenance: curriculum.provenance, provenanceByKey: {} };
  }

  const params = await prepareGoalNoticeParamsStep({ context, inputs: researched, scope });

  if (params) {
    return reconcileNoticeGraph({ graph, params, references });
  }

  const covered = await checkGraphCoverageStep({
    ...context,
    graph,
    inputs: researched,
    references,
    scope,
  });

  const named = await nameTopicSkills({
    analytics: toContentAnalytics({ ...context, scope }),
    graph: covered.graph,
    language: scope.language,
  });

  return { ...covered, graph: named, provenance: curriculum.provenance, provenanceByKey: {} };
}

async function landReading({
  before,
  context,
  curriculum,
  references,
  researched,
  scope,
  waitsForReading = false,
}: {
  before: GoalCurriculumInputs;
  context: GoalRunContext;
  curriculum: BuiltCurriculum;
  references: Reference[];
  researched: GoalCurriculumInputs;
  scope: CurriculumScope;
  waitsForReading?: boolean;
}) {
  const { examBlueprintId: blueprintId, id: goalId } = researched.goal;

  if (!blueprintId) {
    return;
  }

  const covered = await checkResearchedGraph({
    context,
    curriculum,
    references,
    researched,
    scope,
  });

  const pruned = await pruneNoticeGraphStep({
    graph: covered.graph,
    outline: researched.graphPrompt.examBlueprint,
  });

  const changed =
    covered.changed || pruned.droppedKeys.length > 0 || before.goal.examBlueprintId !== blueprintId;

  const graph = changed
    ? await mergeAddedTwins({ context, curriculum, graph: pruned.graph, scope })
    : pruned.graph;

  const { provenance, provenanceByKey } = covered;

  const [idsByKey, courseIdsByKey] = await Promise.all([
    changed
      ? saveAddedSkills({ context, curriculum, graph, provenance, provenanceByKey, scope })
      : curriculum.idsByKey,
    findGoalCourses({
      ...context,
      courses: graph.courses,
      goal: researched.goal,
      product: researched.product,
      provenance,
      resolved: curriculum.courseIdsByKey,
      scope,
    }),
  ]);

  const keptIds = new Set(graph.skills.flatMap((skill) => idsByKey[skill.key] ?? []));

  const droppedSkillIds = pruned.droppedKeys.flatMap((key) => {
    const id = curriculum.idsByKey[key];
    return id && !keptIds.has(id) ? [id] : [];
  });

  const input = { courseIdsByKey, goalId, graph, idsByKey };

  const early =
    waitsForReading &&
    (await claimNoticeLanding(goalId)) &&
    (await retryPlanConflicts(followNoticeStep, {
      ...input,
      droppedNoticeSkillIds: droppedSkillIds,
      platform: context.analytics.platform ?? null,
      provenance: curriculum.provenance,
    }));

  if (changed && !early) {
    await retryPlanConflicts(applyNoticeGraphStep, { ...input, blueprintId, droppedSkillIds });
  }

  const isSetUp = await finishSetup(goalId);

  if (early || changed || isSetUp) {
    await fitPlanTopics({ analytics: context.analytics, goalId, wait: "learner" });
  }

  await keepExamGraph({ courseIdsByKey, curriculum, graph, idsByKey, researched, scope });
  await endNoticeWait(goalId);
  await proposeNoticeChangeStep({ goalId });

  if (changed || isSetUp) {
    await Promise.all([
      outlinePlanAhead({ context, forGuest: researched.isGuest, goalId }),
      preparePlacementItems({ ...context, forPlacement: true, goalId }),
    ]);
  }
}

/** Material uploaded after a shared plan was built is the learner's own: it never reaches that plan. */
function isLateMaterial({
  researched,
  scope,
}: {
  researched: GoalCurriculumInputs;
  scope: CurriculumScope;
}): boolean {
  return researched.hasMaterial && !scope.ownerId;
}

async function reconcile({
  context,
  curriculum,
  inputs,
  researchId,
  scope,
}: ReconcileInput & { researchId: string }) {
  const researched = await loadResearchedInputs({ inputs, late: true, researchId });

  if (!researched || isLateMaterial({ researched, scope })) {
    return;
  }

  const waitsForReading = await claimNoticeLanding(inputs.goal.id);

  await landReading({
    before: inputs,
    context,
    curriculum,
    references: listResearchedReferences({ after: researched, before: inputs }),
    researched,
    scope,
    waitsForReading,
  });
}

export async function reconcileResearch({ researchId, ...input }: ReconcileInput): Promise<void> {
  if (!researchId || !isBuiltBeforeResearch({ inputs: input.inputs, researchId })) {
    return;
  }

  const goalId = input.inputs.goal.id;
  const [outcome] = await settle("researchReconcile", [reconcile({ ...input, researchId })]);

  await finishSetup(goalId);
  await endNoticeWait(goalId);

  if (outcome.status === "rejected") {
    await trackGenerationFailedStep({
      analytics: input.context.analytics,
      contentKind: "curriculum",
      task: "research-reconcile",
    });
  }
}

export async function reconcileStoredPlan({
  context,
  curriculum,
  inputs,
  researchId,
  scope,
}: ReconcileInput & { researchId: string }): Promise<void> {
  const [outcome] = await settle("researchReconcile", [
    loadResearchedInputs({ inputs, late: true, researchId }).then(async (researched) => {
      if (!researched?.goal.examBlueprintId || isLateMaterial({ researched, scope })) {
        return;
      }

      const references = [researched.blueprintReference, ...researched.references].filter(
        (reference) => reference !== null,
      );

      await landReading({ before: inputs, context, curriculum, references, researched, scope });
    }),
  ]);

  if (outcome.status === "rejected") {
    await trackGenerationFailedStep({
      analytics: context.analytics,
      contentKind: "curriculum",
      task: "research-reconcile",
    });
  }
}
