import { type SchoolDay } from "@zoonk/core/schools/today/see-school-day";
import { type CircleState } from "./class-circle";

/** What a class's circle says to whoever runs the school: late to be taken, or taken with nobody unexplained. */
export function getClassDayState({
  now,
  schoolClass: { came, unexplained, untaken },
}: {
  now: number;
  schoolClass: SchoolDay["classes"][number];
}): CircleState {
  if (untaken.some(({ lateAt }) => Date.parse(lateAt) <= now)) {
    return "untaken";
  }

  return came && unexplained === 0 ? "accounted" : "plain";
}
