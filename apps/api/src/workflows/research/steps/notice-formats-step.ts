import { recordNoticeFormats } from "@zoonk/core/library/exams/read-question-formats";

export async function recordNoticeFormatsStep(input: Parameters<typeof recordNoticeFormats>[0]) {
  "use step";
  return recordNoticeFormats(input);
}
