"use server";

import { runTeamsCapability } from "@zoonk/core/teams/access/run-teams-capability";
import {
  addDocumentAddress,
  type addDocumentFile,
  openDocumentUpload,
  readDocumentAgain,
  skipUnreadPages,
  takeOutDocument,
} from "@zoonk/core/teams/documents/change-documents";
import { sendDocumentFile } from "@zoonk/core/teams/documents/send-document-file";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type Input, NOT_FOUND, changeFor } from "./change-for";

/** Where the browser sends one file, straight to our private storage. Null for whoever may not. */
export async function openUploadAction(company: Unchecked<string>, fileName: Unchecked<string>) {
  if (typeof company !== "string") {
    return null;
  }

  const answer = await runTeamsCapability({
    capability: openDocumentUpload,
    company,
    sent: { fileName },
  });

  return answer.status === "ready" ? openDocumentUpload.output.parse(answer.data) : null;
}

export async function addFileAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof addDocumentFile>>,
) {
  return typeof company === "string"
    ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Its own schema reads what was sent.
      sendDocumentFile({ company, input: input as Input<typeof addDocumentFile> })
    : NOT_FOUND;
}

export async function addAddressAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof addDocumentAddress>>,
) {
  return changeFor(addDocumentAddress, company, input);
}

export async function readAgainAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof readDocumentAgain>>,
) {
  return changeFor(readDocumentAgain, company, input);
}

export async function skipUnreadAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof skipUnreadPages>>,
) {
  return changeFor(skipUnreadPages, company, input);
}

export async function takeOutAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof takeOutDocument>>,
) {
  return changeFor(takeOutDocument, company, input);
}
