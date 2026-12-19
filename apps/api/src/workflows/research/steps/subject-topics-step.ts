import {
  readExamSubjectTopics,
  warmExamSubjectTopics,
} from "@zoonk/core/library/exams/read-subject-topics";

export async function readSubjectTopicsStep(input: Parameters<typeof readExamSubjectTopics>[0]) {
  "use step";
  return readExamSubjectTopics(input);
}

export async function warmSubjectTopicsStep(input: Parameters<typeof warmExamSubjectTopics>[0]) {
  "use step";
  await warmExamSubjectTopics(input);
}
