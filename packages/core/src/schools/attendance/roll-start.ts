import { listMeetings } from "../day/class-meets";
import { type ClassDays } from "../day/read-class";
import { type RollSlot } from "./roll-slots";

/** When a class with no timetable is taken to have begun, for the first time of the day and the second. */
const USUAL_STARTS = ["09:00", "13:00"] as const;
const NOON = "12:00";

/** When the class begins the part of the day a roll is for, by the school's clock. */
export function getRollStart({
  calendar,
  day,
  rules,
  slot: { slot, starts },
  subjects,
}: Pick<ClassDays, "calendar" | "rules"> & {
  day: string;
  slot: RollSlot;
  subjects: readonly { meets: unknown }[];
}): string {
  if (starts !== null) {
    return starts;
  }

  const isSecond = slot > 1;

  const [first] = subjects
    .flatMap(({ meets }) => listMeetings({ calendar, date: day, meets, rules }))
    .flatMap((meeting) => meeting.starts ?? [])
    .filter((time) => !isSecond || time >= NOON)
    .toSorted();

  return first ?? USUAL_STARTS[isSecond ? 1 : 0];
}
