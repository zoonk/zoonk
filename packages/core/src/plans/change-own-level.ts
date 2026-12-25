import "server-only";
import { foundRow, tables } from "@zoonk/db";
import { findAudienceGoal } from "../goals/_utils/goal-audience-evidence";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { getOwnLevel } from "../learner/placement/placement-contract";
import { settleOnboardingMissions } from "../onboarding-missions/settle-onboarding-missions";
import { withOnboardingMissions } from "../onboarding-missions/with-onboarding-missions";
import {
  type LessonAudience,
  getBuiltAudience,
  writeAudienceChoice,
} from "./_utils/audience-change";
import { findOwnedPlan, loadPlanChangeView } from "./_utils/owned-plan";
import { toPlanChangePayload } from "./_utils/plan-change-payload";
import { type PlanContext } from "./_utils/plan-context";
import { replaceWaitingProposals } from "./_utils/replace-waiting-proposals";
import { revalidatePlanTags } from "./_utils/replan";
import { type OwnLevelChangeInput, type OwnLevelChangeResult } from "./own-level-contract";
import { OWN_LEVEL_SOURCE } from "./plan-change-sources";
import { withPlanRetry } from "./plan-conflict";
import { type PlanChangeView } from "./plan-view-contract";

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

      const change = foundRow(
        await tx
          .insert(tables.planChanges)
          .values({
            kind: "edited",
            payload: toPlanChangePayload({
              operations,
              pathEffect: {
                audience: { after: audience, before: getBuiltAudience(current) },
                lessonsAdded: 0,
                lessonsRemoved: 0,
                topics: [],
              },
              source: OWN_LEVEL_SOURCE,
            }),
            planId: plan.id,
            reason: OWN_AUDIENCE_NOTE,
            status: "applied",
          })
          .returning(),
      );

      await settleOnboardingMissions(tx, { userId: goal.userId });

      return change.id;
    },
  );

  if (changeId === "notFound") {
    return changeId;
  }

  revalidatePlanTags(goal.userId);

  return changeId ? loadPlanChangeView(changeId) : null;
}

type OwnLevelRequest = { goalId: string; input: OwnLevelChangeInput };

export function changeOwnLevel(request: OwnLevelRequest) {
  return withOnboardingMissions({
    done: ["ready"],
    goalId: request.goalId,
    write: () => changeOwnedLevel(request),
  });
}

async function changeOwnedLevel({ goalId, input }: OwnLevelRequest): Promise<OwnLevelChangeResult> {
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

    return {
      ownLevel: {
        audienceChange,
        change: null,
        direction: "same",
        level: getOwnLevel({ goal: context.goal }),
        testOuts: [],
      },
      status: "ready",
    };
  });
}
