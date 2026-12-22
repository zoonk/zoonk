import { type FollowUp } from "@zoonk/core/follow-ups/follow-up-contract";
import { startOnce } from "../../_shared/run-token";
import { type DocumentReadingInput, brandDocumentWorkflow } from "./document-workflow";
import { listDueDocumentsStep } from "./steps";

/** A file sent while another reading runs is read after it, under a token of its own. */
function getDocumentToken({ documentId, pathname }: DocumentReadingInput): string {
  return ["brand-document", documentId, pathname].filter(Boolean).join(":");
}

export function startDocumentReading({
  input,
}: Extract<FollowUp, { kind: "readBrandDocument" }>): Promise<string> {
  return startOnce(brandDocumentWorkflow, [input], getDocumentToken(input));
}

/** Every address whose week is up. */
export async function readDueDocuments(): Promise<number> {
  const documentIds = await listDueDocumentsStep();

  await Promise.all(
    documentIds.map((documentId) =>
      startOnce(brandDocumentWorkflow, [{ documentId }], getDocumentToken({ documentId })),
    ),
  );

  return documentIds.length;
}
