import { type AttendanceMeaning } from "@zoonk/db";
import { type YearRules } from "../places/year-schema";

export type AttendanceCode = YearRules["attendance"]["codes"][number];

export function toMeaning({ meaning }: Pick<AttendanceCode, "meaning">): AttendanceMeaning {
  return meaning === "not-expected" ? "notExpected" : meaning;
}

/** The place's own code for a meaning. The first is the plain one. */
export function findCode(
  { attendance }: Pick<YearRules, "attendance">,
  meaning: AttendanceCode["meaning"],
): AttendanceCode | null {
  return attendance.codes.find((code) => code.meaning === meaning) ?? null;
}
