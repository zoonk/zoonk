import "server-only";
import { type Goal, type StudySessionBlock, db } from "@zoonk/db";
import {
  getGoalContentLanguage,
  inLearnerScript,
} from "../../language/reading-script/_utils/learner-script";
import { type GoalNext, type GoalStop } from "../goal-next-contract";
import {
  type OpenStopResult,
  type StartStopInput,
  type StartStopResult,
  type StopNotStarted,
} from "../stop-action-contract";
import { buildGoalNext, loadGoalNext } from "./goal-agenda";
import { type PathFacts, type ReadBlueprint, loadPathFacts } from "./path-facts";
import { type StartedBlock } from "./start-on-path";
import { getStopOpening } from "./stop-opening";
import { findStopTarget } from "./stop-target";
import { toPathStopView } from "./stop-views";

type StartedStop = { block: StudySessionBlock | undefined; facts: PathFacts; now: Date };

export async function answerChanged({ goal }: { goal: Goal }): Promise<StopNotStarted> {
  const next = await loadGoalNext({ goal, now: new Date() });
  return next ? { next, status: "changed" } : { status: "notFound" };
}

async function findStartedStop({
  facts,
  goal,
  next,
  now,
  stopKey,
}: {
  facts: PathFacts;
  goal: Goal;
  next: GoalNext;
  now: Date;
  stopKey: string;
}): Promise<GoalStop | null> {
  const block = next.status === "study" ? [...next.block.stops, next.review] : [];
  const returning = next.status === "preparing" ? null : next.returning;

  const stop = [next.datedMock, next.mistakes, ...block, returning].find(
    (shown) => shown?.key === stopKey,
  );

  if (stop) {
    return stop;
  }

  const target = findStopTarget({ facts, stopKey });

  return target.kind === "path"
    ? inLearnerScript(await toPathStopView({ ...target, client: db, facts, goal, now }), {
        fresh: true,
        language: getGoalContentLanguage(goal),
        userId: goal.userId,
      })
    : null;
}

type SavedStart = {
  goal: Goal;
  input: StartStopInput;
  readBlueprint: ReadBlueprint;
  started: StartedBlock;
};

async function loadStarted({
  goal,
  input: { timeZone },
  readBlueprint,
  started,
}: SavedStart): Promise<StartedStop | null> {
  const now = new Date();

  const [facts, block] = await Promise.all([
    loadPathFacts({ goal, now, readBlueprint, timeZone }),
    db.query.studySessionBlocks.findFirst({ where: { id: started.blockId } }),
  ]);

  return facts && { block, facts, now };
}

async function answerWithNext(
  { goal, input: { stopKey }, readBlueprint, started }: SavedStart,
  { block, facts, now }: StartedStop,
): Promise<StartStopResult> {
  const next = await buildGoalNext({ client: db, facts, goal, now, readBlueprint });
  const stop = await findStartedStop({ facts, goal, next, now, stopKey });

  if (!block || !stop) {
    return { next, status: "changed" };
  }

  const fightId = stop.kind === "trickster" ? stop.planItemId : null;

  return {
    next,
    opening: getStopOpening({ block, fightId, sessionId: started.sessionId }),
    status: "started",
    stop,
  };
}

export async function answerStarted(saved: SavedStart): Promise<StartStopResult> {
  const current = await loadStarted(saved);
  return current ? answerWithNext(saved, current) : { status: "notFound" };
}

/**
 * Answers only where the stop opens. The path as it is now settles that for a stop it still holds.
 * Any other, such as a lesson to redo that another tab just skipped, needs what's next to tell
 * whether it's still there.
 */
export async function answerOpened(saved: SavedStart): Promise<OpenStopResult> {
  const current = await loadStarted(saved);

  if (!current) {
    return { status: "notFound" };
  }

  const { block, facts } = current;
  const target = findStopTarget({ facts, stopKey: saved.input.stopKey });

  if (block?.status === "active" && (target.kind === "path" || target.kind === "longTask")) {
    const fightId = target.kind === "path" && target.item.kind === "boss" ? target.item.id : null;

    return {
      opening: getStopOpening({ block, fightId, sessionId: saved.started.sessionId }),
      status: "opened",
    };
  }

  const answer = await answerWithNext(saved, current);
  return answer.status === "started" ? { opening: answer.opening, status: "opened" } : answer;
}
