import "server-only";
import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import {
  applyWrittenTaskSubjects,
  findWrittenTaskSubjects,
  listTaskSubjectInputs,
} from "@zoonk/ai/tasks/research/find-written-task-subjects";
import { loadSourceDocuments } from "../sources/load-source-documents";

/** Ties each written task to the subjects the notice says its questions are on; none without written tasks. */
export async function readWrittenTaskSubjects({
  extraction,
  sourceIds,
  ...input
}: Omit<Parameters<typeof findWrittenTaskSubjects>[0], "documents" | "names" | "tasks"> & {
  extraction: BlueprintExtraction;
  sourceIds: string[];
}) {
  const asked = listTaskSubjectInputs(extraction);

  if (asked.tasks.length === 0 || asked.names.length === 0) {
    return extraction;
  }

  const documents = await loadSourceDocuments(sourceIds);
  const found = await findWrittenTaskSubjects({ ...input, ...asked, documents });

  return applyWrittenTaskSubjects({ extraction, found: found?.data ?? [] });
}
