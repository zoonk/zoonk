import "server-only";
import { type Goal } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag, getGoalsCacheTag, getLearnerModelCacheTag } from "../cache/tags";
import { FIGHT_QUESTIONS, MIN_FIGHT_QUESTIONS } from "../checkpoints/checkpoint-rules";
import { canWriteStopQuestions } from "../checkpoints/stop-questions";
import { loadAnytimeMockSetup } from "../exams/mocks/_utils/anytime-mock-setup";
import { mockPaperKey, oweMockPaper } from "../exams/mocks/_utils/mock-supply-request";
import { studyGoalAt } from "../learner/_utils/goal-time-zone";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { refreshGoalPath } from "../plans/refresh-goal-path";
import { StudyBlockStartUnchangedError } from "../sessions/_utils/start-block-transaction";
import { type StartStudyBlockResult } from "../sessions/start-study-block";
import { answerChanged, answerOpened, answerStarted } from "./_utils/answer-start";
import { oweDatedPaper } from "./_utils/dated-mock-paper";
import { loadNewDayMissions } from "./_utils/day-record";
import { type PathFacts, type ReadBlueprint, startBlueprint } from "./_utils/path-facts";
import { type Startable, planTarget, startDay } from "./_utils/plan-target";
import { requestStopWriting } from "./_utils/request-stop-writing";
import { loadSavedFacts } from "./_utils/save-path";
import { loadStartMistakesInputs } from "./_utils/stage-mistakes";
import {
  type StartedBlock,
  type StopStart,
  startDailyReview,
  startDatedMock,
  startPathStop,
  startStageMistakes,
} from "./_utils/start-on-path";
import { type StopBlockPlan } from "./_utils/stop-block-plan";
import { findStopTarget } from "./_utils/stop-target";
import { writeMockStop } from "./_utils/write-mock-stop";
import { changedStop, writeStop } from "./_utils/write-stop";
import {
  type OpenStopResult,
  type StartStopInput,
  type StartStopResult,
  type StopNotStarted,
} from "./stop-action-contract";

type Attempt = {
  afterWriting: boolean;
  /** Nobody can write more questions, so a fight starts with the ones there are. */
  asksWhatThereIs?: boolean;
  goal: Goal;
  input: StartStopInput;
};

type SaveStopResult =
  | StopNotStarted
  | { goal: Goal; readBlueprint: ReadBlueprint; started: StartedBlock; status: "saved" };

type Refusal = Exclude<StartStudyBlockResult, { status: "ready" }>;

/**
 * A fight that found too few questions asks for the missing ones once. When there's nothing to
 * write, it starts with the ones there are. With still too few, it asks those where no one can write
 * more, and else stays due for another try: only the learner's own skip passes over it.
 */
async function answerQuestionsNeeded({
  attempt,
  plan,
  target,
}: {
  attempt: Attempt;
  plan: StopBlockPlan | "resume";
  target: Startable;
}): Promise<SaveStopResult> {
  if (plan === "resume" || plan.status !== "ready" || attempt.asksWhatThereIs) {
    return { status: "questionsNeeded" };
  }

  const { skillIds } = plan.block.payload;

  if (attempt.afterWriting) {
    return (await canWriteStopQuestions({ goal: attempt.goal, skillIds }))
      ? { status: "questionsNeeded" }
      : saveOwnedStop({ ...attempt, asksWhatThereIs: true });
  }

  const requested = await requestStopWriting({
    attempt,
    questions: FIGHT_QUESTIONS,
    skillIds,
    target,
  });

  return requested ?? saveOwnedStop({ ...attempt, afterWriting: true });
}

async function answerRefusal({
  attempt,
  facts,
  plan,
  refusal,
  target,
}: {
  attempt: Attempt;
  facts: PathFacts;
  plan: StopBlockPlan | "resume";
  refusal: Refusal;
  target: Startable;
}): Promise<SaveStopResult> {
  const { goal } = attempt;

  switch (refusal.status) {
    case "lessonRefused":
    case "needsChoice":
    case "plusRequired":
    case "signUpRequired":
    case "unauthorized":
      return refusal;
    case "questionsNeeded":
      return answerQuestionsNeeded({ attempt, plan, target });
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
  attempt,
  facts,
  plan,
  target,
}: {
  attempt: Attempt;
  facts: PathFacts;
  plan: StopBlockPlan | "resume";
  target: Startable;
}): Promise<StopNotStarted | null> {
  const { goal } = attempt;

  if (plan === "resume") {
    return null;
  }

  if (plan.status === "lessonNotWritten") {
    return { status: "writingNeeded", writing: { kind: "lesson", lessonId: plan.lessonId } };
  }

  if (plan.status === "essayNotWritten") {
    return { status: "writingNeeded", writing: { input: plan.input, kind: "essay" } };
  }

  if (plan.status === "questionsNotWritten") {
    const { questions, skillIds } = plan;

    const writing = await requestStopWriting({ attempt, questions, skillIds, target });
    return writing ?? { status: "questionsNeeded" };
  }

  if (plan.status === "gone") {
    // A lesson withdrawn with its row still on the path leaves it as the path is built again.
    if (target.kind === "path") {
      await refreshGoalPath({ goalId: goal.id });
    }

    return answerChanged({ goal });
  }

  return !plan.starts && !facts.subscribed ? { status: "plusRequired" } : null;
}

function getMinQuestions({ afterWriting, asksWhatThereIs }: Attempt): number {
  if (asksWhatThereIs) {
    return 1;
  }

  return afterWriting ? MIN_FIGHT_QUESTIONS : FIGHT_QUESTIONS;
}

async function saveOwnedStop(attempt: Attempt): Promise<SaveStopResult> {
  const { stopKey, timeZone } = attempt.input;
  const now = new Date();
  const goal = await studyGoalAt({ goal: attempt.goal, now, timeZone });
  const readBlueprint = startBlueprint(goal);
  const facts = await loadSavedFacts({ goal, now, readBlueprint, timeZone });

  if (!facts) {
    return { status: "notFound" };
  }

  const target = findStopTarget({ facts, stopKey });

  if (target.kind === "changed") {
    return answerChanged({ goal });
  }

  const owned = { ...attempt, goal };
  const day = startDay({ facts, goal, now, readBlueprint });
  const plan = await planTarget({ afterWriting: attempt.afterWriting, day, target });
  const unready = await answerUnready({ attempt: owned, facts, plan, target });

  if (unready) {
    return unready;
  }

  const mockSetup =
    target.kind === "turn" || (target.kind === "longTask" && target.longTask.task.kind === "mock")
      ? await loadAnytimeMockSetup({ goal, wording: "store" })
      : undefined;

  const start: StopStart = {
    goal,
    minQuestions: getMinQuestions(attempt),
    missions: await loadNewDayMissions(day),
    mistakes: target.kind === "mistakes" ? await loadStartMistakesInputs(goal) : undefined,
    mockSetup,
    now,
    plan: plan !== "resume" && plan.status === "ready" ? plan : null,
    stopKey,
    timeZone,
  };

  const { data: outcome, error } = await safeAsync(() =>
    writeStop({ facts, goal, timeZone }, (tx) => {
      if (target.kind === "turn") {
        return startDatedMock(tx, start);
      }

      if (target.kind === "mistakes") {
        return startStageMistakes(tx, { ...start, stage: target.stage });
      }

      return target.kind === "review" ? startDailyReview(tx, start) : startPathStop(tx, start);
    }),
  );

  if (error instanceof StudyBlockStartUnchangedError) {
    const refusal = error.result;

    return refusal.status === "ready"
      ? answerChanged({ goal })
      : answerRefusal({ attempt: owned, facts, plan, refusal, target });
  }

  if (error) {
    throw error;
  }

  if (outcome.status === "stale") {
    return changedStop(attempt.input);
  }

  revalidateCacheTags([
    getGoalsCacheTag(goal.userId),
    getAllowanceCacheTag(goal.userId),
    getLearnerModelCacheTag(goal.userId),
  ]);

  if (outcome.status === "changed") {
    return answerChanged({ goal });
  }

  return { goal, readBlueprint, started: outcome, status: "saved" };
}

async function saveStop(input: StartStopInput): Promise<SaveStopResult> {
  const owned = await findOwnedGoal(input.goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  return owned.goal.status === "active"
    ? saveOwnedStop({ afterWriting: input.afterWriting ?? false, goal: owned.goal, input })
    : { status: "goalNotActive" };
}

/**
 * Starts any stop on the signed-in learner's path that isn't over, or goes on with it. On
 * `writingNeeded`, the caller gets that content written, then sends the same start again: nothing
 * was created, claimed or counted.
 */
export async function startStop(input: StartStopInput): Promise<StartStopResult> {
  const saved = await saveStop(input);
  return saved.status === "saved" ? answerStarted({ ...saved, input }) : saved;
}

/** `startStop` for a caller that only opens the stop, so it doesn't wait for what's next to be built. */
export async function openStop(input: StartStopInput): Promise<OpenStopResult> {
  const saved = await saveStop(input);
  return saved.status === "saved" ? answerOpened({ ...saved, input }) : saved;
}
