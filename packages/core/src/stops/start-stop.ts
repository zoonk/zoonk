import "server-only";
import { type Goal, db } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag, getGoalsCacheTag, getLearnerModelCacheTag } from "../cache/tags";
import { FIGHT_QUESTIONS } from "../checkpoints/checkpoint-rules";
import { canWriteStopQuestions } from "../checkpoints/stop-questions";
import { loadAnytimeMockSetup } from "../exams/mocks/_utils/anytime-mock-setup";
import { mockPaperKey, oweMockPaper } from "../exams/mocks/_utils/mock-supply-request";
import { studyGoalAt } from "../learner/_utils/goal-time-zone";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { refreshGoalPath } from "../plans/refresh-goal-path";
import { StudyBlockStartUnchangedError } from "../sessions/_utils/start-block-transaction";
import { type StartStudyBlockResult } from "../sessions/start-study-block";
import { answerChanged, answerOpened, answerStarted } from "./_utils/answer-start";
import { buildDailyReview } from "./_utils/daily-review";
import { oweDatedPaper } from "./_utils/dated-mock-paper";
import { loadNewDayMissions } from "./_utils/day-record";
import { loadPathAgenda } from "./_utils/goal-agenda";
import { type PathFacts, type ReadBlueprint, startBlueprint } from "./_utils/path-facts";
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
import { planReviewBlock, planStopBlock } from "./_utils/stop-blocks";
import { type StopTarget, findStopTarget } from "./_utils/stop-target";
import { writeMockStop } from "./_utils/write-mock-stop";
import { changedStop, writeStop } from "./_utils/write-stop";
import {
  type OpenStopResult,
  type StartStopInput,
  type StartStopResult,
  type StopNotStarted,
} from "./stop-action-contract";

type Attempt = { afterWriting: boolean; asPractice?: boolean; goal: Goal; input: StartStopInput };

type SaveStopResult =
  | StopNotStarted
  | { goal: Goal; readBlueprint: ReadBlueprint; started: StartedBlock; status: "saved" };

type Startable = Exclude<StopTarget, { kind: "changed" }>;

type Refusal = Exclude<StartStudyBlockResult, { status: "ready" }>;

function isUnderWay(target: Exclude<Startable, { kind: "mistakes" | "review" }>): boolean {
  switch (target.kind) {
    case "longTask":
      return target.longTask.active !== null;
    case "turn":
      return Boolean(target.turn.blockId);
    case "path":
    case "returning":
      return target.active !== null;
    default:
      return target satisfies never;
  }
}

function startDay(input: {
  facts: PathFacts;
  goal: Goal;
  now: Date;
  readBlueprint: ReadBlueprint;
}) {
  const day: {
    agenda?: ReturnType<typeof loadPathAgenda>;
    review?: ReturnType<typeof buildDailyReview>;
  } = {};

  function readReview() {
    day.review ??= buildDailyReview(input);
    return day.review;
  }

  function readAgenda() {
    day.agenda ??= loadPathAgenda({ ...input, client: db, readReview });
    return day.agenda;
  }

  return { ...input, readAgenda, readReview };
}

/** A stop that already has its block goes on with it, so nothing is built for it again. */
async function planTarget({
  attempt: { afterWriting, asPractice },
  day,
  target,
}: {
  attempt: Pick<Attempt, "afterWriting" | "asPractice">;
  day: ReturnType<typeof startDay>;
  target: Startable;
}): Promise<StopBlockPlan | "resume"> {
  // A stage's mistakes are picked under the lock, where their run under way is found too.
  if (target.kind === "mistakes") {
    return "resume";
  }

  if (target.kind !== "review") {
    return isUnderWay(target)
      ? "resume"
      : planStopBlock({ ...day, afterWriting, asPractice, target });
  }

  const next = await day.readAgenda();
  const review = next.status === "study" ? next.review : null;

  if (review?.status === "active") {
    return "resume";
  }

  return review?.status === "todo" ? planReviewBlock(await day.readReview()) : { status: "gone" };
}

/**
 * A fight that found too few questions asks for the missing ones once. When there's nothing to
 * write, it starts with the ones there are. With still too few, it opens as a practice where no one
 * can write more, and else stays due for another try: only the learner's own skip passes over it.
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
  if (plan === "resume" || plan.status !== "ready" || attempt.asPractice) {
    return { status: "questionsNeeded" };
  }

  const { skillIds } = plan.block.payload;

  if (attempt.afterWriting) {
    return (await canWriteStopQuestions({ goal: attempt.goal, skillIds }))
      ? { status: "questionsNeeded" }
      : saveOwnedStop({ ...attempt, asPractice: true });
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
  const plan = await planTarget({ attempt, day, target });
  const unready = await answerUnready({ attempt: owned, facts, plan, target });

  if (unready) {
    return unready;
  }

  const mockSetup =
    target.kind === "turn" || (target.kind === "longTask" && target.longTask.task.kind === "mock")
      ? await loadAnytimeMockSetup({ goal, wording: "store" })
      : undefined;

  const start: StopStart = {
    afterWriting: attempt.afterWriting,
    goal,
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
