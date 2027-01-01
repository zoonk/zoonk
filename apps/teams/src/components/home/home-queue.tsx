import { type QueueEntry } from "@zoonk/core/teams/today/order-queue";
import { type seeToday } from "@zoonk/core/teams/today/see-today";
import { type z } from "zod";
import { type OnHome } from "./on-home";
import { Queue } from "./queue";
import { type QueueItem } from "./queue-item";
import { toFinishedItem } from "./use-other-items";
import { useQueueItem } from "./use-queue-item";

const NOTHING: z.output<typeof seeToday.output>["finished"] = [];
const NO_ITEMS: readonly QueueItem[] = [];

/** What waits for somebody, and what they finished where there's room left. */
export function HomeQueue({
  also = NO_ITEMS,
  empty,
  entries,
  finished = NOTHING,
  ...onHome
}: OnHome & {
  /** After what waits, such as the first thing a company made and hasn't given. */
  also?: readonly QueueItem[];
  empty?: React.ReactNode;
  entries: readonly QueueEntry[];
  finished?: z.output<typeof seeToday.output>["finished"];
}) {
  const toItem = useQueueItem(onHome);

  return (
    <Queue
      empty={empty}
      finished={finished.map((one) => toFinishedItem(onHome.company, one))}
      items={[...entries.map((entry) => toItem(entry)), ...also]}
    />
  );
}
