import { readWrittenTaskSubjects } from "@zoonk/core/library/exams/read-written-task-subjects";

export async function readWrittenTaskSubjectsStep(
  input: Parameters<typeof readWrittenTaskSubjects>[0],
) {
  "use step";
  return readWrittenTaskSubjects(input);
}
