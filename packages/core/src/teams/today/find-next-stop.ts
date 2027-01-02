import { type z } from "zod";
import { type seeToday } from "./see-today";

type Month = NonNullable<z.output<typeof seeToday.output>["month"]>;

function isTicked({ kind, who }: Month["items"][number]): boolean {
  return kind === "meet" || (kind === "do" && who === null);
}

/** What they can do now of their first month: something they tick, or something that opens. */
export function findNextStop({ items, open }: Month): Month["items"][number] | null {
  return (
    items.find(
      (item) =>
        !item.doneOn && (isTicked(item) || open.some(({ id: workId }) => workId === item.workId)),
    ) ?? null
  );
}
