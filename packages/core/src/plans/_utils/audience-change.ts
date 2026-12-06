import "server-only";
import { type Goal, type PlanChange, type TransactionClient } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { type PlanOperation } from "../plan-contract";
import { type AudienceCause, type AudienceMove, type LessonAudience } from "../planner/plan-effect";
import { parsePlanChangePayload, toPlanChangePayload } from "./plan-change-payload";
import { type PlanContext } from "./plan-context";
import { replaceWaitingProposals } from "./replace-waiting-proposals";
import { revalidatePlanTags } from "./replan";

export const AUDIENCE_SOURCE = "audience";

/**
 * Why an audience switch was offered. A verdict carries the judge's evidence hash, so a new reading
 * of the learner's background is new evidence; a behavior offer is made once per goal and audience.
 */
export type AudienceEvidence = `verdict:${string}` | "goDeeper" | "hardWindow";

type AudienceGoal = Pick<Goal, "audience" | "audienceChoice" | "id" | "userId">;

type SetAudience = Extract<PlanOperation, { kind: "setAudience" }>;

const owedAudienceSchema = z.object({ audience: z.enum(["general", "practitioner"]) });

export function getBuiltAudience(goal: Pick<Goal, "audience">): LessonAudience {
  return goal.audience === "practitioner" ? "practitioner" : "general";
}

export function findAudienceOperation(
  operations: readonly PlanOperation[],
): SetAudience | undefined {
  return operations.find((operation): operation is SetAudience => operation.kind === "setAudience");
}

/** The audience a rebuild still owed is building the goal's lessons for, if it was asked for one. */
export async function readOwedAudience({
  db,
  goal,
}: {
  db: TransactionClient;
  goal: Pick<Goal, "id" | "userId">;
}): Promise<LessonAudience | null> {
  const owed = await db.followUp.findUnique({
    select: { failedAt: true, input: true },
    where: { userKindKey: { key: goal.id, kind: "rebuildGoalCurriculum", userId: goal.userId } },
  });

  if (!owed || owed.failedAt || !isJsonObject(owed.input)) {
    return null;
  }

  return owedAudienceSchema.safeParse(owed.input).data?.audience ?? null;
}

/** The audience the goal's lessons are written for, or are being written for. */
async function readCurrentAudience({
  db,
  goal,
}: {
  db: TransactionClient;
  goal: AudienceGoal;
}): Promise<LessonAudience> {
  return (await readOwedAudience({ db, goal })) ?? getBuiltAudience(goal);
}

function getCause(evidence: AudienceEvidence): AudienceCause {
  if (evidence === "goDeeper") {
    return "goDeeper";
  }

  return evidence === "hardWindow" ? "hardLessons" : "background";
}

export function toAudienceMove({
  audience,
  evidence,
  goal,
}: {
  audience: LessonAudience;
  evidence?: AudienceEvidence;
  goal: Pick<Goal, "audience">;
}): AudienceMove {
  return {
    after: audience,
    before: getBuiltAudience(goal),
    ...(evidence && { cause: getCause(evidence) }),
  };
}

export function toAudienceEffect(move: AudienceMove) {
  return {
    audience: move,
    endDateAfter: null,
    endDateBefore: null,
    lessonsAdded: 0,
    lessonsRemoved: 0,
  };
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
  const earlier = await tx.planChange.findMany({
    select: { payload: true },
    where: { payload: { equals: evidence, path: ["audienceEvidence"] }, planId },
  });

  return earlier.some(
    (change) =>
      findAudienceOperation(parsePlanChangePayload(change.payload).operations)?.audience ===
      audience,
  );
}

/** An offer is the day's one change card: a day with a living-plan change or an offer has had it. */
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
 * Internal: the caller holds the learner's lock and has read `goal` in the same transaction. Writes nothing when the lessons are
 * already (or being) written for `audience`, when the learner chose their audience and the offer
 * comes from a verdict, when the same evidence was offered before (whatever the answer was), or
 * when `day` already had its change card.
 */
export async function writeAudienceProposal({
  audience,
  day,
  evidence,
  goal,
  planId,
  tx,
}: {
  audience: LessonAudience;
  /** The learner's study day the offer is for, whose one change card it takes. */
  day?: string;
  evidence: AudienceEvidence;
  goal: AudienceGoal;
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
    return null;
  }

  const operations: SetAudience[] = [{ audience, kind: "setAudience" }];

  const created = await tx.planChange.create({
    data: {
      kind: "edited",
      payload: toPlanChangePayload({
        ...(day && { audienceDay: day }),
        audienceEvidence: evidence,
        effect: toAudienceEffect(toAudienceMove({ audience, evidence, goal })),
        operations,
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
  const current = await readCurrentAudience({ db: tx, goal });

  if (goal.audienceChoice !== audience) {
    await tx.goal.update({ data: { audienceChoice: audience }, where: { id: goal.id } });
  }

  if (current === audience) {
    return false;
  }

  await oweFollowUps({
    db: tx,
    followUps: [{ input: { audience, goalId: goal.id }, kind: "rebuildGoalCurriculum" }],
    userId: goal.userId,
  });

  return true;
}

/**
 * Internal: the learner accepted an offer to switch. Lessons for another audience are written by
 * the rebuild it owes, so nothing in the plan moves yet: the current lessons stay playable until the
 * new ones are ready. Null when it applied, a conflict when the offer was already answered.
 */
export async function acceptAudience({
  audience,
  change,
  context,
}: {
  audience: LessonAudience;
  change: PlanChange;
  context: PlanContext;
}): Promise<{ status: "conflict" } | null> {
  const refusal = await writeLearnerChange(
    { lockPlanIds: [context.plan.id], userId: context.goal.userId },
    async (tx) => {
      const { count } = await tx.planChange.updateMany({
        data: {
          payload: toPlanChangePayload({
            ...parsePlanChangePayload(change.payload),
            fromProposal: true,
          }),
          status: "applied",
        },
        where: { id: change.id, planId: context.plan.id, status: "proposed" },
      });

      if (count === 0) {
        return unchanged({ status: "conflict" as const });
      }

      const goal = await tx.goal.findUniqueOrThrow({ where: { id: context.goal.id } });
      await writeAudienceChoice({ audience, goal, tx });

      return null;
    },
  );

  if (!refusal) {
    revalidatePlanTags(context.goal.userId);
  }

  return refusal;
}
