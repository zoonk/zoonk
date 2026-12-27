import { findPlace } from "./find-place";

/** How old the students of a grade are, as its place says. Null for a grade it doesn't have. */
export function getGradeAge({
  gradeKey,
  place,
}: {
  gradeKey: string | undefined;
  place: string;
}): number | null {
  const grades = findPlace({ code: place }).stages.flatMap((stage) => stage.grades);
  return grades.find(({ key }) => key === gradeKey)?.age ?? null;
}
