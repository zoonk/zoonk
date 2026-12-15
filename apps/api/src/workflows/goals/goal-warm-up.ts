import { type CurriculumScope } from "@zoonk/core/library/curriculum/curriculum-scope";
import { toContentAnalytics } from "@zoonk/core/library/generation/content-analytics";
import { type WarmUpClaim } from "@zoonk/core/library/warm-ups/claim-warm-up";
import { sleep } from "workflow";
import { repeatUntil } from "../_shared/repeat-until";
import { reportFromWorkflow } from "../_shared/workflow-report";
import { type GoalRunContext } from "./goal-run-context";
import {
  decideGoalScopeStep,
  keepMaterialPrivate,
  loadGoalCurriculumStep,
} from "./steps/goal-curriculum-steps";
import { goalProgressStep } from "./steps/goal-progress-step";
import {
  canShowWarmUpStep,
  checkWarmUpStep,
  claimWarmUpStep,
  failWarmUpStep,
  readWarmUpStatusStep,
  saveWarmUpStep,
  warmUpRepairStep,
  writeWarmUpStep,
} from "./steps/goal-warm-up-steps";

async function writeDeck({
  claim,
  context,
  goalId,
  scope,
}: {
  claim: Extract<WarmUpClaim, { status: "claimed" }>;
  context: GoalRunContext;
  goalId: string;
  scope: CurriculumScope;
}): Promise<string | null> {
  const { id, input } = claim;
  const { workflowRunId } = context;
  const analytics = toContentAnalytics({ ...context, scope });

  try {
    const written = await writeWarmUpStep({ analytics, id, input, workflowRunId });

    if (!written) {
      return null;
    }

    const checked = await checkWarmUpStep({ analytics, id, input, workflowRunId, written });

    return checked ? await saveWarmUpStep({ checked, goalId, id, workflowRunId, written }) : null;
  } catch (error) {
    await Promise.all([
      failWarmUpStep({ id, workflowRunId }),
      reportFromWorkflow("Writing a goal's warm-up failed", { error }),
    ]);

    return null;
  }
}

export async function prepareWarmUp({
  context,
  goalId,
  scope,
}: {
  context: GoalRunContext;
  goalId: string;
  scope: CurriculumScope;
}): Promise<void> {
  const warmUpId = await getDeck({ context, goalId, scope }).catch(async (error: unknown) => {
    await reportFromWorkflow("Preparing a goal's warm-up failed", { error });
    return null;
  });

  // A wait shows the quiz's skeleton while the goal's deck is on its way, so every end reaches it.
  await goalProgressStep(
    warmUpId
      ? { entityId: goalId, status: "completed", step: "warmUpReady", warmUpId }
      : { entityId: goalId, status: "completed", step: "warmUpFailed" },
  ).catch((error: unknown) =>
    reportFromWorkflow("Telling a learner their warm-up is ready failed", { error }),
  );
}

async function getDeck({
  context,
  current,
  goalId,
  scope,
}: {
  context: GoalRunContext;
  current?: boolean;
  goalId: string;
  scope: CurriculumScope;
}): Promise<string | null> {
  const { workflowRunId } = context;
  const claim = await claimWarmUpStep({ current, goalId, scope, workflowRunId });

  if (claim.status === "none") {
    return null;
  }

  if (claim.status === "ready") {
    return claim.id;
  }

  if (claim.status === "claimed") {
    return writeDeck({ claim, context, goalId, scope });
  }

  const followed = await repeatUntil({
    done: ({ status }) => status !== "writing",
    run: () => readWarmUpStatusStep(claim.id),
    times: 30,
    wait: () => sleep("2s"),
  });

  return followed.status === "ready" ? claim.id : null;
}

/**
 * A goal whose plan is built gets the deck for its current exam or subject, on a run no wait
 * follows, replacing one an older run linked for another scope. A goal whose learner already
 * finished a lesson gets none, since no wait would show it.
 */
export async function prepareGoalWarmUp({
  goalId,
  repair,
  workflowRunId,
}: {
  goalId: string;
  repair?: boolean;
  workflowRunId: string;
}): Promise<void> {
  if (repair) {
    const needed = await warmUpRepairStep(goalId);

    if (needed.status === "needed") {
      const context = { analytics: { distinctId: needed.userId, goalId }, workflowRunId };
      await getDeck({ context, goalId, scope: needed.scope });
    }

    return;
  }

  if (!(await canShowWarmUpStep(goalId))) {
    return;
  }

  const inputs = await loadGoalCurriculumStep(goalId);

  if (!inputs?.hasPlanGraph) {
    return;
  }

  const context = { analytics: { distinctId: inputs.goal.userId, goalId }, workflowRunId };
  const scope = await decideGoalScopeStep({ ...context, inputs });

  await getDeck({ context, current: true, goalId, scope: keepMaterialPrivate({ inputs, scope }) });
}
