import "server-only";
import { type Goal, type TransactionClient, prisma } from "@zoonk/db";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { isMemoryEnabled } from "../memory/_utils/memory-access";
import { parsePlanGraph } from "../plans/planner/plan-state";
import {
  findAudienceGoal,
  hasAudienceQuestions,
  readAudienceInputs,
} from "./_utils/goal-audience-evidence";

const ABOUT_YOU_WAIT_MS = 3 * 60 * 1000;

type AudienceWait = "ready" | "waiting" | "timedOut" | "skipped";

async function withAudienceGoal<T>(
  goalId: string,
  fallback: T,
  run: (
    tx: TransactionClient,
    userId: string,
  ) => ReturnType<Parameters<typeof writeLearnerChange<T>>[1]>,
): Promise<T> {
  const goal = await prisma.goal.findUnique({ select: { userId: true }, where: { id: goalId } });

  return goal
    ? writeLearnerChange({ userId: goal.userId }, (tx) => run(tx, goal.userId))
    : fallback;
}

/** A workflow retry uses the goal's saved deadline instead of starting a new wait. */
export function readGoalAudienceWait(goalId: string): Promise<AudienceWait> {
  return withAudienceGoal<AudienceWait>(goalId, "skipped", async (tx, userId) => {
    const goal = await findAudienceGoal(tx, goalId);

    if (
      !goal ||
      goal.userId !== userId ||
      goal.audienceChoice ||
      goal.audienceBuildStartedAt ||
      goal.planRevealedAt
    ) {
      return unchanged("skipped");
    }

    const now = Date.now();

    if (goal.audienceWaitUntil) {
      if (!(await isMemoryEnabled(userId, tx))) {
        return unchanged("skipped");
      }

      if (goal.audienceWaitReleasedAt) {
        return unchanged("ready");
      }

      return unchanged(goal.audienceWaitUntil.getTime() > now ? "waiting" : "timedOut");
    }

    const { hasBackground, state } = await readAudienceInputs({ goal, tx });

    if (state.profile?.memoryEnabled === false) {
      return unchanged("skipped");
    }

    const answered = state.answers.some(
      (answer) =>
        answer.outcome === "answered" &&
        (answer.question === "work" || answer.question === "studies"),
    );

    if (
      goal.subjectIsDiscipline === false ||
      !hasAudienceQuestions({ goal, state }) ||
      answered ||
      hasBackground
    ) {
      return unchanged("ready");
    }

    await tx.goal.update({
      data: { audienceWaitUntil: new Date(now + ABOUT_YOU_WAIT_MS) },
      where: { id: goalId },
    });

    return "waiting";
  });
}

/** Freeze the audience before the opening, graph and warm-up start from the same scope. */
export function startGoalAudienceBuild({
  goalId,
  timedOut,
}: {
  goalId: string;
  timedOut: boolean;
}): Promise<Goal["audience"]> {
  return withAudienceGoal<Goal["audience"]>(goalId, null, async (tx, userId) => {
    const goal = await findAudienceGoal(tx, goalId);

    if (!goal || goal.userId !== userId) {
      const kept = await tx.goal.findUnique({
        select: { audience: true },
        where: { id: goalId, userId },
      });

      return unchanged(kept?.audience ?? null);
    }

    if (goal.audienceBuildStartedAt || parsePlanGraph(goal.plan?.graph).skills.length > 0) {
      return unchanged(goal.audience);
    }

    const { hash, state } = await readAudienceInputs({ goal, tx });
    const currentVerdict = hash !== null && hash === goal.audienceEvidenceHash;

    const inferred =
      currentVerdict && !timedOut
        ? goal.audienceJudgedPractitioner
        : goal.audience === "practitioner";

    const practitioner = goal.audienceChoice ? goal.audienceChoice === "practitioner" : inferred;

    const audience = practitioner ? ("practitioner" as const) : null;

    await tx.goal.update({
      data: { audience, audienceBuildStartedAt: new Date() },
      where: { id: goalId },
    });

    if (!goal.audienceChoice && hash && !currentVerdict && !hasAudienceQuestions({ goal, state })) {
      await oweFollowUps({
        db: tx,
        followUps: [{ input: { goalId }, kind: "judgeGoalAudience" }],
        userId: goal.userId,
      });
    }

    return audience;
  });
}
