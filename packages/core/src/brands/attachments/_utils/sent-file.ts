import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { deleteUploadedBlob, readUploadedBlob } from "../../../library/sources/upload-blob";
import { isCompanyFile } from "../../documents/_utils/company-file";

type SentFile = { organizationId: string; pathname: string };

async function isDocumentFile(pathname: string): Promise<boolean> {
  const documents = await db.$count(
    tables.brandDocuments,
    matching.brandDocuments({ OR: [{ replacementUrl: pathname }, { url: pathname }] }),
  );

  return documents > 0;
}

/**
 * Whether it's a file someone on the team sent for a lesson. A document's file is in the same folder
 * and stays, so one of those isn't.
 */
export async function isSentFile({ organizationId, pathname }: SentFile): Promise<boolean> {
  return isCompanyFile({ organizationId, pathname }) && !(await isDocumentFile(pathname));
}

/** A picture, clip or recording someone on the team put in the company's place for one. */
export async function readSentFile(file: SentFile): Promise<Uint8Array | null> {
  const blob = (await isSentFile(file)) ? await readUploadedBlob(file.pathname) : null;
  return blob?.bytes ?? null;
}

export async function deleteSentFile(pathname: string): Promise<void> {
  if (await isDocumentFile(pathname)) {
    return;
  }

  const { error } = await safeAsync(() => deleteUploadedBlob(pathname));

  if (error) {
    reportFailure("A picture's upload stayed after it was read; it expires in a day", { error });
  }
}
