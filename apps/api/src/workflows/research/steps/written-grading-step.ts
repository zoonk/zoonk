import { readExamWrittenGrading } from "@zoonk/core/library/exams/read-written-grading";

export async function readWrittenGradingStep(input: Parameters<typeof readExamWrittenGrading>[0]) {
  "use step";
  return readExamWrittenGrading(input);
}
