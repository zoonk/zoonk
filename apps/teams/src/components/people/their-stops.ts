import { type ShownMonthItem } from "@zoonk/core/teams/path/month-contract";

/** Whoever reads answers for it, or somebody else does and whoever leads may say it's done. */
export type StopBy = "asked" | "leads";

export type OpenStop = { by: StopBy; item: ShownMonthItem };

/** The practices and the talks before a question have to be over: nobody answers it from nothing. */
function waitsForMore(item: ShownMonthItem, items: readonly ShownMonthItem[]): boolean {
  return items.some(
    ({ doneOn, dueOn, kind }) =>
      (kind === "meet" || kind === "practice") &&
      !doneOn &&
      dueOn !== null &&
      item.dueOn !== null &&
      dueOn <= item.dueOn,
  );
}

/** Something they do themselves, even where somebody else hears of it. */
function isTheirs({ day, kind, who }: ShownMonthItem): boolean {
  return kind !== "say" && (day > 0 || !who);
}

/** Who can say it's done, besides the new person. Null once it is, and for what's only theirs. */
export function findStopBy({
  item,
  items,
  me,
}: {
  item: ShownMonthItem;
  items: readonly ShownMonthItem[];
  me: string;
}): StopBy | null {
  if (item.doneOn || (item.kind === "say" && waitsForMore(item, items))) {
    return null;
  }

  if (item.who?.id === me) {
    return "asked";
  }

  return item.who && !isTheirs(item) ? "leads" : null;
}

/** The first thing that waits for whoever reads, from its day on. What comes before day one waits at once. */
export function findMyStop({
  items,
  me,
  today,
}: {
  items: readonly ShownMonthItem[];
  me: string;
  today: Date;
}): OpenStop | null {
  const item = items.find(
    (one) =>
      findStopBy({ item: one, items, me }) === "asked" &&
      (one.day === 0 || !one.dueOn || one.dueOn <= today),
  );

  return item ? { by: "asked", item } : null;
}
