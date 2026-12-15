import { refreshOlderExamPdfs } from "@zoonk/core/library/sources/refresh-older-exam-pdfs";
import { readPublicPages } from "../../research/read-upload-workflow";

export async function refreshOlderExamPdfsStep(sourceIds: string[]): Promise<void> {
  "use step";
  await refreshOlderExamPdfs(sourceIds, readPublicPages);
}
