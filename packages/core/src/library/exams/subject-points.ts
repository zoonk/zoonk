import { type ExamStructure } from "./blueprint-contract";
import { listSubjectPlaces } from "./subject-places";

export function getSubjectPoints({
  structure,
  subject,
}: {
  structure: ExamStructure;
  subject: ExamStructure["subjects"][number];
}): number | null {
  const points = listSubjectPlaces({ structure, subject }).map((place) => place.points);

  return points.every((value) => value !== null)
    ? points.reduce((sum, value) => sum + value, 0)
    : null;
}
