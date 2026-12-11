import { refreshOlderExamPdfs } from "@zoonk/core/library/sources/refresh-older-exam-pdfs";

export async function refreshOlderExamPdfsStep(sourceIds: string[]): Promise<void> {
  "use step";
  await refreshOlderExamPdfs(sourceIds);
}
