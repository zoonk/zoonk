import { type OwedFollowUp } from "@zoonk/core/follow-ups/follow-up-contract";
import { startOnce } from "../../_shared/run-token";
import { brandDocumentWorkflow } from "./document-workflow";
import { listDueDocumentsStep } from "./steps";

export function startDocumentReading({
  id,
  input,
  revision,
}: Pick<Extract<OwedFollowUp, { kind: "readBrandDocument" }>, "id" | "input" | "revision">) {
  // A file sent while another is read is an ask of its own, which waits its turn.
  return startOnce(brandDocumentWorkflow, [input], `brand-document-ask:${id}:${revision}`);
}

/** Every address whose week is up, and every document still waiting to be read. */
export async function readDueDocuments(): Promise<number> {
  const documentIds = await listDueDocumentsStep();

  await Promise.all(
    documentIds.map((documentId) =>
      startOnce(brandDocumentWorkflow, [{ documentId }], `brand-document-due:${documentId}`),
    ),
  );

  return documentIds.length;
}
