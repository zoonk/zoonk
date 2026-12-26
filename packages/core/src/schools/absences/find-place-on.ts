import { type Enrollment } from "@zoonk/db";
import { isOpenOnDay } from "../access/school-day";

const PLACES = {
  where: { kind: "main" },
  with: { schoolClass: { columns: { name: true } } },
} as const;

/** What was a second record of theirs keeps the classes it had. */
export const WITH_PLACES = {
  with: { enrollments: PLACES, merged: { columns: {}, with: { enrollments: PLACES } } },
} as const;

type Placed = Pick<Enrollment, "classId" | "endsOn" | "gradeKey" | "startsOn"> & {
  schoolClass: { name: string };
};

/** Where a child was on the day of their absence. */
export function findPlaceOn(
  {
    enrollments,
    merged,
  }: { enrollments: readonly Placed[]; merged: readonly { enrollments: readonly Placed[] }[] },
  day: Date,
): Placed | undefined {
  return [...enrollments, ...merged.flatMap((other) => other.enrollments)].find((place) =>
    isOpenOnDay(place, day),
  );
}
