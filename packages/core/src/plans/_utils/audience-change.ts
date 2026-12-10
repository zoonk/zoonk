import "server-only";
import { type Goal, type PlanChange, type TransactionClient } from "@zoonk/db";
import {
  findAudienceGoal,
  getAudienceVerdictKey,
  readAudienceInputs,
} from "../../goals/_utils/goal-audience-evidence";
import { readGoalRebuildRequest, setGoalRebuildAudience } from "../../goals/goal-rebuild-follow-up";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { type AudienceMove } from "../path/path-effect-contract";
import { type PlanOperation } from "../plan-contract";
import { parsePlanChangePayload, toPlanChangePayload } from "./plan-change-payload";
import { type PlanContext } from "./plan-context";
import { replaceWaitingProposals } from "./replace-waiting-proposals";
import { revalidatePlanTags } from "./replan";

export type LessonAudience = "general" | "practitioner";

export const AUDIENCE_SOURCE = "audience";

/**
 * Why an audience switch was offered. A verdict carries an opaque key, so a new reading
 * of the learner's background is new evidence; a behavior offer is made once per goal and audience.
 */
export type AudienceEvidence = `verdict:${string}` | "goDeeper" | "hardWindow";

type AudienceGoal = Pick<Goal, "audience" | "audienceChoice" | "id" | "userId">;

type SetAudience = Extract<PlanOperation, { kind: "setAudience" }>;

function getCause(evidence: AudienceEvidence): NonNullable<AudienceMove["cause"]> {
  if (evidence === "goDeeper") {
    return "goDeeper";
  }

  return evidence === "hardWindow" ? "hardLessons" : "background";
}

export function getBuiltAudience(goal: Pick<Goal, "audience">): LessonAudience {
  return goal.audience === "practitioner" ? "practitioner" : "general";
}

export function findAudienceOperation(
  operations: readonly PlanOperation[],
): SetAudience | undefined {
  return operations.find((operation): operation is SetAudience => operation.kind === "setAudience");
}

async function readCurrentAudience({
  db,
  goal,
}: {
  db: TransactionClient;
  goal: AudienceGoal;
}): Promise<LessonAudience> {
  const owed = await readGoalRebuildRequest({ db, goal });
  return (owed?.failed ? null : owed?.audience) ?? getBuiltAudience(goal);
}

async function hasSameEvidence({
  audience,
  evidence,
  planId,
  tx,
}: {
  audience: LessonAudience;
  evidence: AudienceEvidence;
  planId: string;
  tx: TransactionClient;
}): Promise<boolean> {
  const earlier = await tx.planChange.findFirst({
    select: { id: true },
    where: {
      AND: [
        { payload: { equals: evidence, path: ["audienceEvidence"] } },
        { payload: { array_contains: [{ audience, kind: "setAudience" }], path: ["operations"] } },
      ],
      planId,
    },
  });

  return earlier !== null;
}

async function hasDayCard({
  day,
  planId,
  tx,
}: {
  day: string;
  planId: string;
  tx: TransactionClient;
}): Promise<boolean> {
  const count = await tx.planChange.count({
    where: {
      OR: [
        { payload: { equals: day, path: ["livingPlanDay"] } },
        { payload: { equals: day, path: ["audienceDay"] } },
      ],
      planId,
    },
  });

  return count > 0;
}

/**
 * Read `goal` in the same transaction under the learner's lock. An answered or replaced offer
 * still counts as having used its evidence and study day's change card.
 */
export async function writeAudienceProposal({
  audience,
  day,
  evidence,
  goal,
  onDayTaken,
  planId,
  tx,
}: {
  audience: LessonAudience;
  day?: string;
  evidence: AudienceEvidence;
  goal: AudienceGoal;
  onDayTaken?: () => Promise<void>;
  planId: string;
  tx: TransactionClient;
}): Promise<{ changeId: string } | null> {
  if (evidence.startsWith("verdict:") && goal.audienceChoice) {
    return null;
  }

  if ((await readCurrentAudience({ db: tx, goal })) === audience) {
    return null;
  }

  if (await hasSameEvidence({ audience, evidence, planId, tx })) {
    return null;
  }

  if (day && (await hasDayCard({ day, planId, tx }))) {
    await onDayTaken?.();
    return null;
  }

  const operations: SetAudience[] = [{ audience, kind: "setAudience" }];

  const created = await tx.planChange.create({
    data: {
      kind: "edited",
      payload: toPlanChangePayload({
        ...(day && { audienceDay: day }),
        audienceEvidence: evidence,
        operations,
        pathEffect: {
          audience: { after: audience, before: getBuiltAudience(goal), cause: getCause(evidence) },
          lessonsAdded: 0,
          lessonsRemoved: 0,
          topics: [],
        },
        source: AUDIENCE_SOURCE,
      }),
      planId,
      reason: `Lessons could suit a ${audience} audience better.`,
      status: "proposed",
    },
  });

  await replaceWaitingProposals({
    applied: false,
    except: created.id,
    operations,
    planId,
    source: AUDIENCE_SOURCE,
    tx,
  });

  return { changeId: created.id };
}

/**
 * Internal: the learner's own answer, inside a write that holds their lock. Their choice wins over
 * any later verdict, and the rebuild it owes writes the new lessons while the current ones stay
 * playable: `Goal.audience` moves only when the new lessons are published.
 */
export async function writeAudienceChoice({
  audience,
  goal,
  tx,
}: {
  audience: LessonAudience;
  goal: AudienceGoal;
  tx: TransactionClient;
}): Promise<boolean> {
  if (goal.audienceChoice !== audience) {
    await tx.goal.update({ data: { audienceChoice: audience }, where: { id: goal.id } });
  }

  return setGoalRebuildAudience({
    audience: getBuiltAudience(goal) === audience ? undefined : audience,
    db: tx,
    goal,
  });
}

export async function acceptAudience({
  audience,
  change,
  context,
}: {
  audience: LessonAudience;
  change: PlanChange;
  context: PlanContext;
}): Promise<{ status: "conflict" } | { status: "withdrawn" } | null> {
  const refusal = await writeLearnerChange(
    { lockPlanIds: [context.plan.id], userId: context.goal.userId },
    async (tx) => {
      const goal = await findAudienceGoal(tx, context.goal.id);

      if (!goal || goal.userId !== context.goal.userId) {
        return unchanged({ status: "conflict" as const });
      }

      const payload = parsePlanChangePayload(change.payload);
      const evidence = payload.audienceEvidence;

      // A background the learner changed after the offer was written no longer backs it: it's
      // withdrawn, since accepting it again can never succeed.
      if (evidence?.startsWith("verdict:")) {
        const { hash } = await readAudienceInputs({ goal, tx });

        if (
          !hash ||
          hash !== goal.audienceEvidenceHash ||
          evidence !== getAudienceVerdictKey({ goalId: goal.id, hash })
        ) {
          const { count } = await tx.planChange.updateMany({
            data: { status: "replaced" },
            where: { id: change.id, planId: context.plan.id, status: "proposed" },
          });

          return count === 0
            ? unchanged({ status: "conflict" as const })
            : { status: "withdrawn" as const };
        }
      }

      const { count } = await tx.planChange.updateMany({
        data: {
          payload: toPlanChangePayload({ ...payload, fromProposal: true }),
          status: "applied",
        },
        where: { id: change.id, planId: context.plan.id, status: "proposed" },
      });

      if (count === 0) {
        return unchanged({ status: "conflict" as const });
      }

      await writeAudienceChoice({ audience, goal, tx });

      return null;
    },
  );

  if (refusal?.status !== "conflict") {
    revalidatePlanTags(context.goal.userId);
  }

  return refusal;
}
