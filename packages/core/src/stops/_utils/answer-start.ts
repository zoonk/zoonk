import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { type GoalNext, type GoalStop } from "../goal-next-contract";
import { type StartStopInput, type StartStopResult } from "../stop-action-contract";
import { buildGoalNext, loadGoalNext } from "./goal-agenda";
import { type PathFacts, type ReadBlueprint, loadPathFacts } from "./path-facts";
import { type StartedBlock } from "./start-on-path";
import { getStopOpening } from "./stop-opening";
import { findStopTarget } from "./stop-target";
import { toPathStopView } from "./stop-views";

export async function answerChanged({ goal }: { goal: Goal }): Promise<StartStopResult> {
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
  const mistakes = next.status === "finished" ? null : next.mistakes;
  const returning = next.status === "preparing" ? null : next.returning;

  const stop = [next.datedMock, mistakes, ...block, returning].find(
    (shown) => shown?.key === stopKey,
  );

  if (stop) {
    return stop;
  }

  const target = findStopTarget({ facts, stopKey });

  return target.kind === "path"
    ? toPathStopView({ ...target, client: prisma, facts, goal, now })
    : null;
}

export async function answerStarted({
  goal,
  input: { stopKey, timeZone },
  readBlueprint,
  started,
}: {
  goal: Goal;
  input: StartStopInput;
  readBlueprint: ReadBlueprint;
  started: StartedBlock;
}): Promise<StartStopResult> {
  const now = new Date();

  const [facts, block] = await Promise.all([
    loadPathFacts({ goal, now, readBlueprint, timeZone }),
    prisma.orm.public.StudySessionBlock.where({ id: started.blockId }).first(),
  ]);

  if (!facts) {
    return { status: "notFound" };
  }

  const next = await buildGoalNext({ client: prisma, facts, goal, now, readBlueprint });
  const stop = await findStartedStop({ facts, goal, next, now, stopKey });

  return block && stop
    ? {
        next,
        opening: getStopOpening({ block, sessionId: started.sessionId, stop }),
        status: "started",
        stop,
      }
    : { next, status: "changed" };
}
