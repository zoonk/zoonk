import { type ExamStructure } from "../../library/exams/blueprint-contract";
import {
  getPlannedSubjectQuestions,
  isWrittenTestInPart,
  listSubjectParts,
} from "../../library/exams/subject-questions";
import { isWrittenPart } from "./written-subject";

type Subject = ExamStructure["subjects"][number];

export function listObjectiveSubjectParts({
  structure,
  subject,
}: {
  structure: ExamStructure;
  subject: Subject;
}): (string | null)[] {
  return listSubjectParts(subject).filter(
    (part) =>
      !isWrittenTestInPart({ part, structure, subject }) &&
      (part === null || !isWrittenPart({ name: part, structure })),
  );
}

export function listObjectiveSubjectQuestions(input: {
  structure: ExamStructure;
  subject: Subject;
}) {
  return listObjectiveSubjectParts(input).map((part) => ({
    part,
    questions: getPlannedSubjectQuestions({ ...input, part }),
  }));
}
