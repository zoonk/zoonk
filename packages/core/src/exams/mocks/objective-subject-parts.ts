import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { getPlannedSubjectQuestions } from "../../library/exams/subject-questions";
import { listObjectiveSubjectParts } from "./written-subject";

type Subject = ExamStructure["subjects"][number];

export function listObjectiveSubjectQuestions(input: {
  structure: ExamStructure;
  subject: Subject;
}) {
  return listObjectiveSubjectParts(input).map((part) => ({
    part,
    questions: getPlannedSubjectQuestions({ ...input, part }),
  }));
}
