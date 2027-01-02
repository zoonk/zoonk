import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { listSubjectParts } from "../../library/exams/subject-membership";
import { getStatedSubjectQuestions } from "../../library/exams/subject-questions";
import { sumKnown } from "./sum-known";

/** The notice's own numbers only: a count taken from past papers would read as the official one. */
export function countStatedQuestions({
  structure,
  subject,
}: {
  structure: ExamStructure;
  subject: ExamStructure["subjects"][number];
}): number | null {
  const total = sumKnown(
    listSubjectParts(subject).map((part) =>
      getStatedSubjectQuestions({ part, structure, subject }),
    ),
  );

  return total || null;
}
