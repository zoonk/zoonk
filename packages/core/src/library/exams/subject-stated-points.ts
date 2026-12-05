import { findSubjectNamedPlace, isWrittenTestInPart } from "../../exams/mocks/written-subject";
import { type ExamStructure } from "./blueprint-contract";
import { findSubjectPartNumbers, listSubjectParts } from "./subject-membership";

type SubjectPart = {
  part: string | null;
  structure: ExamStructure;
  subject: ExamStructure["subjects"][number];
};

export function getStatedSubjectPoints({ part, structure, subject }: SubjectPart): number | null {
  const explicit = findSubjectPartNumbers({ part, subject })?.maxPoints;

  if (typeof explicit === "number") {
    return explicit;
  }

  const own = structure.mock?.scoring.parts?.find((entry) => entry.name === subject.name);

  if (
    !own ||
    part !== findSubjectNamedPlace({ structure, subject }) ||
    (listSubjectParts(subject).length === 1 && !isWrittenTestInPart({ part, structure, subject }))
  ) {
    return null;
  }

  return own.maxPoints;
}
