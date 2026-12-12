import { readBlueprintFormats } from "@zoonk/core/library/exams/read-question-formats";

export async function readBlueprintFormatsStep(input: Parameters<typeof readBlueprintFormats>[0]) {
  "use step";
  return readBlueprintFormats(input);
}
