import { readExamSubjectTopics } from "@zoonk/core/library/exams/read-subject-topics";

export async function readSubjectTopicsStep(input: Parameters<typeof readExamSubjectTopics>[0]) {
  "use step";
  return readExamSubjectTopics(input);
}
