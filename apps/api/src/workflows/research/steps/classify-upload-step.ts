import { classifyUpload } from "@zoonk/core/library/sources/classify-upload";

export async function classifyUploadStep(input: Parameters<typeof classifyUpload>[0]) {
  "use step";
  return classifyUpload(input);
}
