import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { getRequestPlatform } from "../analytics/request-platform";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag, getGoalsCacheTag, getLearnerModelCacheTag } from "../cache/tags";
import { CHECKPOINT_QUESTIONS, SHORT_TRICKSTER_QUESTIONS } from "../checkpoints/checkpoint-rules";
import { requestStopQuestions } from "../checkpoints/stop-questions";
import { loadAnytimeMockSetup } from "../exams/mocks/_utils/anytime-mock-setup";
import { mockPaperKey, oweMockPaper } from "../exams/mocks/_utils/mock-supply-request";
import { studyGoalAt } from "../learner/_utils/goal-time-zone";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { writeLearnerChange } from "../learner/_utils/write-learner-change";
import { StudyBlockStartUnchangedError } from "../sessions/_utils/start-block-transaction";
import { type StartStudyBlockResult } from "../sessions/start-study-block";
import { loadNewDayMissions } from "./_utils/day-record";
import { buildGoalNext, loadGoalNext } from "./_utils/load-goal-next";
import {
  type ReadSetBlueprint,
  type SetFacts,
  loadSetFacts,
  startBlueprint,
} from "./_utils/set-facts";
import {
  type StartedBlock,
  type StopStart,
  passOverStop,
  startDailyReview,
  startDatedMock,
  startSetStop,
} from "./_utils/start-in-set";
import {
  type StopBlockPlan,
  planMockBlock,
  planReviewBlock,
  planStopBlock,
} from "./_utils/stop-blocks";
import { getStopOpening } from "./_utils/stop-opening";
import { type StopTarget, findStopTarget } from "./_utils/stop-target";
import { writeMockStop } from "./_utils/write-mock-stop";
import { changedStop, writeStop } from "./_utils/write-stop";
import { type StartStopInput, type StartStopResult } from "./stop-action-contract";

type Attempt = { afterWriting: boolean; goal: Goal; input: StartStopInput };

type Refusal = Exclude<StartStudyBlockResult, { status: "ready" }>;

async function answerChanged({ goal }: Pick<Attempt, "goal">): Promise<StartStopResult> {
  const next = await loadGoalNext({ goal, now: new Date() });
  return next ? { next, status: "changed" } : { status: "notFound" };
}

async function answerStarted({
  goal,
  input,
  readBlueprint,
  started,
}: Pick<Attempt, "goal" | "input"> & {
  readBlueprint: ReadSetBlueprint;
  started: StartedBlock;
}): Promise<StartStopResult> {
  const [next, block] = await Promise.all([
    loadGoalNext({ goal, now: new Date(), readBlueprint, timeZone: input.timeZone }),
    prisma.studySessionBlock.findUnique({ where: { id: started.blockId } }),
  ]);

  const shown = [
    ...(next?.datedMock ? [next.datedMock] : []),
    ...(next?.status === "set" ? [...next.set.stops, ...(next.review ? [next.review] : [])] : []),
  ];

  const stop = shown.find((candidate) => candidate.key === input.stopKey);

  if (!next || !block || !stop) {
    return next ? { next, status: "changed" } : { status: "notFound" };
  }

  return {
    next,
    opening: getStopOpening({ block, sessionId: started.sessionId }),
    status: "started",
    stop,
  };
}

/** A stop that already has its block goes on with it, so nothing is built for it again. */
async function planTarget({
  afterWriting,
  facts,
  goal,
  now,
  readBlueprint,
  target,
}: {
  afterWriting: boolean;
  facts: SetFacts;
  goal: Goal;
  now: Date;
  readBlueprint: ReadSetBlueprint;
  target: Exclude<StopTarget, { kind: "changed" }>;
}): Promise<StopBlockPlan | "resume" | "changed"> {
  if (target.kind === "turn") {
    return target.turn.blockId
      ? "resume"
      : planMockBlock({ day: target.turn.day, facts, goal, readBlueprint });
  }

  if (target.kind === "stop") {
    return target.stop.saved?.blockId
      ? "resume"
      : planStopBlock({
          afterWriting,
          facts,
          goal,
          now,
          readBlueprint,
          set: target.set,
          stop: target.stop,
        });
  }

  const next = await buildGoalNext({ client: prisma, facts, goal, now, readBlueprint });
  const review = next.status === "set" ? next.review : null;

  if (review?.status === "active") {
    return "resume";
  }

  return review?.status === "todo" ? planReviewBlock({ facts, goal, readBlueprint }) : "changed";
}

async function passOver({
  facts,
  goal,
  input,
}: Pick<Attempt, "goal" | "input"> & { facts: SetFacts }) {
  await writeLearnerChange({ lockPlanIds: [facts.planId], userId: goal.userId }, (tx) =>
    passOverStop(tx, {
      goal,
      now: new Date(),
      projected: facts.oldLayout ? facts.items : null,
      setId: input.setId,
      stopKey: input.stopKey,
      timeZone: input.timeZone,
    }),
  );

  revalidateCacheTags([getGoalsCacheTag(goal.userId)]);
  return answerChanged({ goal });
}

/**
 * A fight that found too few questions asks for the missing ones once. When there's nothing to
 * write, it starts with the ones there are, and when even those are too few, the set moves on
 * without it.
 */
async function answerQuestionsNeeded({
  attempt,
  facts,
  plan,
  target,
}: {
  attempt: Attempt;
  facts: SetFacts;
  plan: StopBlockPlan | "resume";
  target: Exclude<StopTarget, { kind: "changed" }>;
}): Promise<StartStopResult> {
  const { afterWriting, goal, input } = attempt;

  if (afterWriting || plan === "resume" || plan.status !== "ready" || target.kind !== "stop") {
    return passOver({ facts, goal, input });
  }

  const { checkpoint, skillIds } = plan.block.payload;

  const request = await requestStopQuestions({
    goal,
    platform: await getRequestPlatform(),
    skillIds,
    target:
      checkpoint?.weeklyActivity === "trickster" ? SHORT_TRICKSTER_QUESTIONS : CHECKPOINT_QUESTIONS,
    targetId: target.stop.planItemId ?? facts.openSet?.id ?? goal.id,
  });

  return request
    ? { status: "writingNeeded", writing: { kind: "questions", request } }
    : startOwnedStop({ ...attempt, afterWriting: true });
}

/**
 * A dated mock whose paper isn't written yet asks for it once, while the turn still waits to start,
 * the same way a mock stop does.
 */
async function oweDatedPaper({
  attempt,
  facts,
  paper,
  turnId,
}: {
  attempt: Attempt;
  facts: SetFacts;
  paper: Parameters<typeof mockPaperKey>[0];
  turnId: string;
}): Promise<StartStopResult> {
  const { goal, input } = attempt;

  const result = await writeStop({ facts, goal, timeZone: input.timeZone }, async (tx, locked) => {
    const current = await loadSetFacts({ client: tx, currentOnly: true, goal: locked, now: new Date() });
    const turn = current?.turns.find((candidate) => candidate.id === turnId);

    if (!turn || turn.status !== "due") {
      return null;
    }

    await oweMockPaper({ goal: locked, paper, planned: true, tx });
    return { status: "requested" as const };
  });

  if (result.status === "stale") {
    return changedStop(input);
  }

  revalidateCacheTags([getGoalsCacheTag(goal.userId)]);

  return {
    status: "writingNeeded",
    writing: { goalId: goal.id, kind: "mock", paper: mockPaperKey(paper) },
  };
}

async function answerRefusal({
  attempt,
  facts,
  plan,
  refusal,
  target,
}: {
  attempt: Attempt;
  facts: SetFacts;
  plan: StopBlockPlan | "resume";
  refusal: Refusal;
  target: Exclude<StopTarget, { kind: "changed" }>;
}): Promise<StartStopResult> {
  const { goal } = attempt;

  switch (refusal.status) {
    case "lessonRefused":
    case "needsChoice":
    case "plusRequired":
    case "signUpRequired":
    case "unauthorized":
      return refusal;
    case "questionsNeeded":
      return answerQuestionsNeeded({ attempt, facts, plan, target });
    case "preparing": {
      if (target.kind === "turn") {
        return oweDatedPaper({ attempt, facts, paper: refusal.paper, turnId: target.turn.id });
      }

      const result = await writeMockStop(
        { facts, goal, input: attempt.input },
        async (tx, current) => {
          await oweMockPaper({ goal: current.goal, paper: refusal.paper, planned: true, tx });
          return { status: "requested" as const };
        },
      );

      if (result.status === "stale") {
        return changedStop(attempt.input);
      }

      revalidateCacheTags([getGoalsCacheTag(goal.userId)]);

      return {
        status: "writingNeeded",
        writing: { goalId: goal.id, kind: "mock", paper: mockPaperKey(refusal.paper) },
      };
    }

    case "blockFinished":
    case "notFound":
      return answerChanged({ goal });
    default:
      return refusal satisfies never;
  }
}

/** What a start answers before it writes anything, when the stop can't start as planned; null when it can. */
async function answerUnready({
  facts,
  goal,
  input,
  plan,
  target,
}: Pick<Attempt, "goal" | "input"> & {
  facts: SetFacts;
  plan: StopBlockPlan | "resume" | "changed";
  target: Exclude<StopTarget, { kind: "changed" }>;
}): Promise<StartStopResult | null> {
  if (plan === "changed") {
    return answerChanged({ goal });
  }

  if (plan === "resume") {
    return null;
  }

  if (plan.status === "lessonNotWritten") {
    return { status: "writingNeeded", writing: { kind: "lesson", lessonId: plan.lessonId } };
  }

  if (plan.status === "essayNotWritten") {
    return { status: "writingNeeded", writing: { input: plan.input, kind: "essay" } };
  }

  if (plan.status === "nothing") {
    return target.kind === "stop" ? passOver({ facts, goal, input }) : answerChanged({ goal });
  }

  return !plan.starts && !facts.subscribed ? { status: "plusRequired" } : null;
}

async function startOwnedStop(attempt: Attempt): Promise<StartStopResult> {
  const { afterWriting, input } = attempt;
  const { setId, stopKey, timeZone } = input;
  const now = new Date();
  const goal = await studyGoalAt({ goal: attempt.goal, now, timeZone });
  const readBlueprint = startBlueprint(goal);
  const facts = await loadSetFacts({ currentOnly: true, goal, now, readBlueprint, timeZone });

  if (!facts) {
    return { status: "notFound" };
  }

  const target = findStopTarget({ facts, goalId: goal.id, setId, stopKey });

  if (target.kind === "changed") {
    return answerChanged({ goal });
  }

  const plan = await planTarget({ afterWriting, facts, goal, now, readBlueprint, target });
  const unready = await answerUnready({ facts, goal, input, plan, target });

  if (unready || plan === "changed") {
    return unready ?? answerChanged({ goal });
  }

  const mockSetup =
    target.kind === "turn" || (target.kind === "stop" && target.stop.kind === "mock")
      ? await loadAnytimeMockSetup({ goal, wording: "store" })
      : undefined;

  const start: StopStart = {
    afterWriting,
    goal,
    missions: await loadNewDayMissions({ facts, goal, now, readBlueprint }),
    mockSetup,
    now,
    plan: plan !== "resume" && plan.status === "ready" ? plan : null,
    projected: facts.oldLayout ? facts.items : null,
    setId,
    stopKey,
    timeZone,
  };

  const { data: outcome, error } = await safeAsync(() =>
    writeStop({ facts, goal, timeZone }, (tx) => {
      if (target.kind === "turn") {
        return startDatedMock(tx, start);
      }

      return target.kind === "review" ? startDailyReview(tx, start) : startSetStop(tx, start);
    }),
  );

  if (error instanceof StudyBlockStartUnchangedError) {
    const refusal = error.result;

    return refusal.status === "ready"
      ? answerChanged({ goal })
      : answerRefusal({ attempt: { ...attempt, goal }, facts, plan, refusal, target });
  }

  if (error) {
    throw error;
  }

  if (outcome.status === "stale") {
    return changedStop(input);
  }

  revalidateCacheTags([
    getGoalsCacheTag(goal.userId),
    getAllowanceCacheTag(goal.userId),
    getLearnerModelCacheTag(goal.userId),
  ]);

  if (outcome.status === "changed") {
    return answerChanged({ goal });
  }

  return answerStarted({ goal, input, readBlueprint, started: outcome });
}

/**
 * Starts a stop of the signed-in learner's goal, or goes on with it, opening its set first. On
 * `writingNeeded`, the caller gets that content written, then sends the same start again: nothing
 * was created, claimed or counted.
 */
export async function startStop(input: StartStopInput): Promise<StartStopResult> {
  const owned = await findOwnedGoal(input.goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  return owned.goal.status === "active"
    ? startOwnedStop({ afterWriting: input.afterWriting ?? false, goal: owned.goal, input })
    : { status: "goalNotActive" };
}
