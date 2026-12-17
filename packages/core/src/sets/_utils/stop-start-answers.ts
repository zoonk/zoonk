import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { type StartStopInput, type StartStopResult } from "../stop-action-contract";
import { loadGoalNext } from "./load-goal-next";
import { type ReadSetBlueprint } from "./set-facts";
import { type StartedBlock } from "./start-in-set";
import { getStopOpening } from "./stop-opening";

export async function answerChanged({ goal }: { goal: Goal }): Promise<StartStopResult> {
  const next = await loadGoalNext({ goal, now: new Date() });
  return next ? { next, status: "changed" } : { status: "notFound" };
}

export async function answerStarted({
  goal,
  input,
  readBlueprint,
  started,
}: { goal: Goal; input: StartStopInput } & {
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
