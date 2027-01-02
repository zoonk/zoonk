import { type TeamsWork } from "@zoonk/db";
import { isExcusedOn } from "../../required/read-excuse";
import { isTheirTurn } from "../../work/_utils/list-needs";
import { type WorkNeed } from "../../work/work-facts";

/** Null for whoever is excused, and for a class: nobody is late for what somebody else has to teach. */
export function getTheirDay(
  work: Parameters<typeof isExcusedOn>[1] & Pick<TeamsWork, "dueOn" | "kind">,
  { needs = [], today }: { needs?: readonly WorkNeed[]; today: Date },
): Date | null {
  const isForOthers = work.kind === "training" && !isTheirTurn(needs);
  return isExcusedOn(today, work) || isForOthers ? null : work.dueOn;
}

type Placed = { atTime: string | null; dueOn: Date | null; id: string; minutes: number | null };

/** Something whose day passed stays first until it's done. */
export function byDayThenLength(a: Placed, b: Placed): number {
  const day = ({ dueOn }: Placed) => (dueOn ? Number(dueOn) : Infinity);
  const length = ({ minutes }: Placed) => minutes ?? 0;

  return (
    (day(a) === day(b) ? 0 : day(a) - day(b)) ||
    (a.atTime ?? "").localeCompare(b.atTime ?? "") ||
    length(a) - length(b) ||
    a.id.localeCompare(b.id)
  );
}
