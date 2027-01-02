import { type Enrollment } from "@zoonk/db";
import { compareStays, isOpenOnDay } from "../access/school-day";

const PLACES = {
  where: { kind: "main" },
  with: { schoolClass: { columns: { name: true } } },
} as const;

/** Of two absences of one day, one stays on the record that was joined, whose classes are all on the one that was kept. */
export const WITH_PLACES = {
  with: { enrollments: PLACES, mergedInto: { columns: {}, with: { enrollments: PLACES } } },
} as const;

type Placed = Pick<Enrollment, "classId" | "endsOn" | "gradeKey" | "startsOn"> & {
  schoolClass: { name: string };
};

/** Where a child was on the day of their absence. */
export function findPlaceOn(
  {
    enrollments,
    mergedInto,
  }: { enrollments: readonly Placed[]; mergedInto: { enrollments: readonly Placed[] } | null },
  day: Date,
): Placed | undefined {
  return [...enrollments, ...(mergedInto?.enrollments ?? [])]
    .toSorted(compareStays)
    .findLast((place) => isOpenOnDay(place, day));
}
