import { sumKnown } from "../../exams/_utils/sum-known";
import { type ExamStructure } from "./blueprint-contract";
import { listScoredSubjectPlaces, listSubjectPlaces } from "./subject-places";

export function getSubjectPoints({
  countedOnly = false,
  structure,
  subject,
}: {
  countedOnly?: boolean;
  structure: ExamStructure;
  subject: ExamStructure["subjects"][number];
}): number | null {
  const places = countedOnly
    ? listScoredSubjectPlaces({ structure, subject })
    : listSubjectPlaces({ structure, subject });

  return sumKnown(
    places.map(({ points }) => points),
    0,
  );
}
