import { type PathItem } from "./path-item";
import { listPathStages } from "./path-stages";
import { type PlanSettings } from "./plan-state";
import { readPracticeAmount } from "./study-choices";

type Row = Parameters<typeof listPathStages>[0][number];

/**
 * The block practices the learner's choice leaves out on `today`: every one with practice off, and
 * with less the ones after a stage's first and third blocks, so practice comes after every second
 * block. One that started or is over stays, and the Trickster's fight and a unit's closer are never
 * left out: the stage needs them.
 */
export function listHiddenPractices({
  items,
  settings,
  startedItemIds,
  today,
}: {
  items: readonly Row[];
  settings: Pick<PlanSettings, "practice">;
  startedItemIds: ReadonlySet<string>;
  today: Date;
}): Set<string> {
  const amount = readPracticeAmount({ settings, today });

  if (amount === "usual" || amount === "more") {
    return new Set();
  }

  return new Set(
    listPathStages(items).flatMap(({ blocks }) =>
      blocks.flatMap(({ closer }, index) =>
        closer?.kind === "practice" &&
        closer.status === "todo" &&
        !(closer.id && startedItemIds.has(closer.id)) &&
        (amount === "off" || index % 2 === 0)
          ? [closer.key]
          : [],
      ),
    ),
  );
}

/** The path as the learner's practice choice reads it today: a practice it leaves out is passed over. */
export function passHiddenPractices<Item extends Pick<PathItem, "key" | "status">>({
  hidden,
  items,
}: {
  hidden: ReadonlySet<string>;
  items: readonly Item[];
}): Item[] {
  return hidden.size === 0
    ? [...items]
    : items.map((item) => (hidden.has(item.key) ? { ...item, status: "skipped" } : item));
}
