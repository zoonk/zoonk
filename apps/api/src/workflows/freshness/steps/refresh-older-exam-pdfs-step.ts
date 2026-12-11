import { refreshOlderExamPdfs } from "@zoonk/core/library/sources/web-sources";

export async function refreshOlderExamPdfsStep(sourceIds: string[]): Promise<void> {
  "use step";
  await refreshOlderExamPdfs(sourceIds);
}
