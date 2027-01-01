import { getNotTakenPath, getRollPath } from "@/lib/school-paths";
import { type WaitingSchool } from "./use-waiting-lines";

/** The classes that owe their attendance by now, and where it's taken: the class itself when it's the only one. */
export function findNotTaken({
  now,
  school: {
    id,
    notTaken: { today, untaken },
  },
}: {
  now: number;
  school: WaitingSchool;
}): { href: string; names: string[] } | null {
  const overdue = untaken.filter(({ lateAt }) => Date.parse(lateAt) <= now);
  const names = [...new Set(overdue.map(({ className }) => className))];
  const [first] = overdue;

  return first
    ? {
        href:
          names.length === 1
            ? getRollPath({ classId: first.classId, day: today, slot: first.slot })
            : getNotTakenPath(id),
        names,
      }
    : null;
}
