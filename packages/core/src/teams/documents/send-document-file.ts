import "server-only";
import { type z } from "zod";
import { dropPassedOver } from "../../brands/documents/register-document";
import { changeTeams } from "../access/run-teams-capability";
import { addDocumentFile } from "./change-documents";

/** For an action: keeps the file that arrived, and deletes one that waited to be read and never will be. */
export async function sendDocumentFile({
  company,
  input,
}: {
  company: string;
  input: z.input<typeof addDocumentFile.input>;
}) {
  const added = await changeTeams(addDocumentFile, { company, input });

  if (added.status === "ready" && added.data.passedOver) {
    const { documentId, passedOver } = added.data;
    await dropPassedOver({ documentId, pathname: passedOver });
  }

  return added;
}
