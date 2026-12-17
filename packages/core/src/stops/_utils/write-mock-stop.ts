import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
import { type PathFacts, loadPathFacts } from "./path-facts";
import { findStopTarget } from "./stop-target";
import { writeStop } from "./write-stop";

type Paper = { stopKey: string; timeZone?: string };

export function unstartedPaper(facts: PathFacts, { stopKey }: Pick<Paper, "stopKey">) {
  const target = findStopTarget({ facts, stopKey });

  return target.kind === "longTask" &&
    target.longTask.task.kind === "mock" &&
    !target.longTask.active
    ? target.longTask
    : null;
}

/** A paper can move or start on another device while the first attempt rolls back for missing stock. */
export function writeMockStop<T extends { status: string }>(
  { facts, goal, input }: { facts: PathFacts; goal: Goal; input: Paper },
  write: (
    tx: TransactionClient,
    current: { facts: PathFacts; goal: Goal; now: Date },
  ) => Promise<T | null>,
) {
  return writeStop(
    { changesPath: true, facts, goal, timeZone: input.timeZone },
    async (tx, locked) => {
      const now = new Date();

      const current = await loadPathFacts({
        client: tx,
        goal: locked,
        now,
        timeZone: input.timeZone,
      });

      if (!current || current.planId !== facts.planId || !unstartedPaper(current, input)) {
        return null;
      }

      return write(tx, { facts: current, goal: locked, now });
    },
  );
}
