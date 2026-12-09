import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../cache/tags";
import { oweGoalLessons } from "../follow-ups/owe-goal-lessons";
import { findAudienceGoal } from "../goals/_utils/goal-audience-evidence";
import { loadGoalPlan } from "../learner/_utils/goal-skill-graph";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { getOwnLevel } from "../learner/placement/placement-contract";
import { type OwnLevel } from "../learner/placement/placement-steps";
import { applyChangeNow } from "./_utils/apply-plan-change";
import { toAudienceEffect, toAudienceMove, writeAudienceChoice } from "./_utils/audience-change";
import { findFoundationOperations } from "./_utils/own-level-foundations";
import { findLevelTestOuts } from "./_utils/own-level-test-outs";
import { findOwnedPlan, loadPlanChangeView } from "./_utils/owned-plan";
import { applyChangeOperations } from "./_utils/part-areas";
import { toPlanChangePayload } from "./_utils/plan-change-payload";
import { type PlanContext } from "./_utils/plan-context";
import { replaceWaitingProposals } from "./_utils/replace-waiting-proposals";
import { revalidatePlanTags } from "./_utils/replan";
import {
  OWN_LEVEL_SOURCE,
  type OwnLevelChangeInput,
  type OwnLevelChangeResult,
} from "./own-level-contract";
import { commitPath } from "./path/commit-path";
import { computePath, hasSavedPath } from "./path/compute-path";
import { withPlanRetry } from "./plan-conflict";
import { type PlanChangeView } from "./plan-view-contract";
import { type LessonAudience } from "./planner/plan-effect";
import { type OnPathLessonStates, refreshGoalPath } from "./refresh-goal-path";
import { refreshGoalPlan } from "./refresh-goal-plan";

/** For logs and admin only; the apps word the foundations from the change's operations. */
const OWN_LEVEL_NOTE = "The learner lowered their own level; foundations were added.";

const LEVEL_ORDER: readonly OwnLevel[] = ["none", "basic", "intermediate", "advanced"];

const UNSTATED_LEVEL: OwnLevel = "intermediate";

function getDirection({ from, to }: { from: OwnLevel | null; to: OwnLevel }) {
  const before = LEVEL_ORDER.indexOf(from ?? UNSTATED_LEVEL);
  const after = LEVEL_ORDER.indexOf(to);

  if (after === before) {
    return "same" as const;
  }

  return after > before ? ("higher" as const) : ("lower" as const);
}

async function writeLevel({
  context,
  level,
  tx,
}: {
  context: PlanContext;
  level: OwnLevel;
  tx: TransactionClient;
}) {
  const goal = await tx.goal.findUniqueOrThrow({ where: { id: context.goal.id } });
  const details = isJsonObject(goal.details) ? goal.details : {};

  if (details.level === level) {
    return unchanged(goal);
  }

  const saved = await tx.goal.update({
    data: { details: { ...details, level } },
    where: { id: goal.id },
  });

  // The level decides what's written ahead, such as where lessons likely start.
  await oweGoalLessons({ db: tx, goalId: goal.id, userId: goal.userId });

  return saved;
}

async function saveLevel({ context, level }: { context: PlanContext; level: OwnLevel }) {
  await writeLearnerChange({ planInputs: true, userId: context.goal.userId }, (tx) =>
    writeLevel({ context, level, tx }),
  );

  revalidateCacheTags([getGoalsCacheTag(context.goal.userId)]);
}

async function addPathFoundations({
  context,
  level,
  onLessonStates,
  operations,
}: {
  context: PlanContext;
  level: OwnLevel;
  onLessonStates?: OnPathLessonStates;
  operations: Awaited<ReturnType<typeof findFoundationOperations>>;
}) {
  const details = isJsonObject(context.goal.details) ? context.goal.details : {};
  const next = { ...context, goal: { ...context.goal, details: { ...details, level } } };
  const applied = await applyChangeOperations({ context: next, operations });

  if ("error" in applied) {
    return null;
  }

  const computed = await computePath({ context: next, state: applied.state });

  const changeId = await commitPath({
    change: {
      kind: "edited",
      payload: toPlanChangePayload({
        operations: applied.operations,
        pathEffect: computed.effect,
        source: OWN_LEVEL_SOURCE,
      }),
      reason: OWN_LEVEL_NOTE,
      status: "applied",
    },
    computed,
    context,
    extraWrites: (tx) => writeLevel({ context, level, tx }),
    onLessonStates,
  });

  return changeId ? loadPlanChangeView(changeId) : null;
}

async function addFoundations({
  context,
  level,
  onLessonStates,
  ordered,
}: {
  context: PlanContext;
  level: OwnLevel;
  onLessonStates?: OnPathLessonStates;
  ordered: boolean;
}): Promise<PlanChangeView | null> {
  const plan = await loadGoalPlan(context.goal.id);
  const operations = await findFoundationOperations({ context, plan });

  if (operations.length === 0) {
    await saveLevel({ context, level });
    return null;
  }

  if (ordered) {
    return addPathFoundations({ context, level, onLessonStates, operations });
  }

  const details = isJsonObject(context.goal.details) ? context.goal.details : {};

  const result = await applyChangeNow({
    context: { ...context, goal: { ...context.goal, details: { ...details, level } } },
    extraWrites: (tx) => writeLevel({ context, level, tx }),
    followToday: true,
    operations,
    reason: OWN_LEVEL_NOTE,
    source: OWN_LEVEL_SOURCE,
  });

  return result.status === "applied" ? loadPlanChangeView(result.changeId) : null;
}

const OWN_AUDIENCE_NOTE = "The learner chose whom their lessons are written for.";

/**
 * Applied at once, as a change the plan's history shows, since the learner asked for it. It
 * replaces a waiting offer to switch, whichever way it pointed.
 */
async function chooseAudience({
  audience,
  context,
}: {
  audience: LessonAudience;
  context: PlanContext;
}): Promise<PlanChangeView | null | "notFound"> {
  const { goal, plan } = context;

  const changeId = await writeLearnerChange(
    { lockPlanIds: [plan.id], userId: goal.userId },
    async (tx) => {
      const current = await findAudienceGoal(tx, goal.id);

      if (!current || current.userId !== goal.userId) {
        return unchanged("notFound" as const);
      }

      const switched = await writeAudienceChoice({ audience, goal: current, tx });
      const operations = [{ audience, kind: "setAudience" as const }];

      await replaceWaitingProposals({
        applied: true,
        operations,
        planId: plan.id,
        source: OWN_LEVEL_SOURCE,
        tx,
      });

      if (!switched) {
        return current.audienceChoice === audience ? unchanged(null) : null;
      }

      const change = await tx.planChange.create({
        data: {
          kind: "edited",
          payload: toPlanChangePayload({
            effect: toAudienceEffect(toAudienceMove({ audience, goal: current })),
            operations,
            source: OWN_LEVEL_SOURCE,
          }),
          planId: plan.id,
          reason: OWN_AUDIENCE_NOTE,
          status: "applied",
        },
      });

      return change.id;
    },
  );

  if (changeId === "notFound") {
    return changeId;
  }

  revalidatePlanTags(goal.userId);

  return changeId ? loadPlanChangeView(changeId) : null;
}

async function changeLevel({
  context,
  goalId,
  level,
  onLessonStates,
  ordered,
}: {
  context: PlanContext;
  goalId: string;
  level: OwnLevel;
  onLessonStates?: OnPathLessonStates;
  ordered: boolean;
}) {
  const direction = getDirection({ from: getOwnLevel({ goal: context.goal }), to: level });

  if (direction !== "lower") {
    await saveLevel({ context, level });
  }

  const [change, testOuts] = await Promise.all([
    direction === "lower" ? addFoundations({ context, level, onLessonStates, ordered }) : null,
    direction === "higher"
      ? loadGoalPlan(goalId).then((plan) => findLevelTestOuts({ level, plan }))
      : [],
  ]);

  const refresh = {
    extraWrites: (tx: TransactionClient) =>
      oweGoalLessons({ db: tx, goalId, userId: context.goal.userId }),
    goalId,
  };

  if (ordered) {
    await refreshGoalPath({ ...refresh, keepsOpenUndo: true, onLessonStates });
  } else {
    await refreshGoalPlan(refresh);
  }

  return { change, direction, testOuts };
}

export async function changeOwnLevel({
  goalId,
  input,
  onLessonStates,
  ordered = false,
}: {
  goalId: string;
  input: OwnLevelChangeInput;
  onLessonStates?: OnPathLessonStates;
  ordered?: boolean;
}): Promise<OwnLevelChangeResult> {
  return withPlanRetry(async () => {
    const current = await findOwnedPlan({ goalId, timeZone: input.timeZone });

    if (current.status !== "ready") {
      return current;
    }

    const { context } = current;

    const audienceChange = input.audience
      ? await chooseAudience({ audience: input.audience, context })
      : null;

    if (audienceChange === "notFound") {
      return { status: "notFound" };
    }

    const levelChange = input.level
      ? await changeLevel({
          context,
          goalId,
          level: input.level,
          onLessonStates,
          ordered: ordered || hasSavedPath(context.plan.inputsKey),
        })
      : { change: null, direction: "same" as const, testOuts: [] };

    return {
      ownLevel: {
        ...levelChange,
        audienceChange,
        level: input.level ?? getOwnLevel({ goal: context.goal }),
      },
      status: "ready",
    };
  });
}
