import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
import { type SetFacts, loadSetFacts } from "./set-facts";
import { findStopTarget } from "./stop-target";
import { writeStop } from "./write-stop";

type Paper = { goalId: string; setId: string; timeZone?: string };

export function unstartedPaper(facts: SetFacts, { goalId, setId }: Paper) {
  const current = findStopTarget({ facts, goalId, setId, stopKey: "mock" });

  return current.kind === "stop" &&
    current.stop.kind === "mock" &&
    !current.stop.saved?.blockId &&
    current.set.stops.length === 1
    ? current.set
    : null;
}

/** A paper can move or start on another device while the first attempt rolls back for missing stock. */
export function writeMockStop<T extends { status: string }>(
  { facts, goal, input }: { facts: SetFacts; goal: Goal; input: Paper },
  write: (
    tx: TransactionClient,
    current: { facts: SetFacts; goal: Goal; now: Date },
  ) => Promise<T | null>,
) {
  return writeStop({ facts, goal, timeZone: input.timeZone }, async (tx, locked) => {
    const now = new Date();

    const current = await loadSetFacts({
      client: tx,
      goal: locked,
      now,
      projected: facts.oldLayout ? facts.items : null,
      timeZone: input.timeZone,
    });

    if (!current || current.planId !== facts.planId || !unstartedPaper(current, input)) {
      return null;
    }

    return write(tx, { facts: current, goal: locked, now });
  });
}
