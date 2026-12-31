import { type QueueEntry } from "@zoonk/core/teams/today/order-queue";
import { type seeToday } from "@zoonk/core/teams/today/see-today";
import { type z } from "zod";
import { Queue } from "./queue";
import { type QueueItem } from "./queue-item";
import { useDecisionItem } from "./use-decision-items";
import { type OnHome } from "./on-home";
import { toFinishedItem, useOwnItem } from "./use-own-items";

const NOTHING: z.output<typeof seeToday.output>["finished"] = [];
const NO_ITEMS: readonly QueueItem[] = [];

/** What waits for somebody, and what they finished where there's room left. */
export function HomeQueue({
  also = NO_ITEMS,
  entries,
  finished = NOTHING,
  ...onHome
}: OnHome & {
  /** After what waits, such as the first thing a company made and hasn't given. */
  also?: readonly QueueItem[];
  entries: readonly QueueEntry[];
  finished?: z.output<typeof seeToday.output>["finished"];
}) {
  const toDecision = useDecisionItem(onHome);
  const toOwn = useOwnItem(onHome);

  const items = entries.map((entry) =>
    entry.kind === "decision" ? toDecision(entry.decision) : toOwn(entry),
  );

  return (
    <Queue
      finished={finished.map((one) => toFinishedItem(onHome.company, one))}
      items={[...items, ...also]}
    />
  );
}
