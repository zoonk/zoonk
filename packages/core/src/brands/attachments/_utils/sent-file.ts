import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { deleteUploadedBlob, readUploadedBlob } from "../../../library/sources/upload-blob";
import { isCompanyFile } from "../../documents/_utils/company-file";

/**
 * A picture or clip someone on the team put in the company's place for one. A document's file is in
 * the same folder and stays, so one of those is null too.
 */
export async function readSentFile({
  organizationId,
  pathname,
}: {
  organizationId: string;
  pathname: string;
}): Promise<Uint8Array | null> {
  if (!isCompanyFile({ organizationId, pathname })) {
    return null;
  }

  const documents = await db.$count(
    tables.brandDocuments,
    matching.brandDocuments({ OR: [{ replacementUrl: pathname }, { url: pathname }] }),
  );

  const blob = documents === 0 ? await readUploadedBlob(pathname) : null;
  return blob?.bytes ?? null;
}

export async function deleteSentFile(pathname: string): Promise<void> {
  const { error } = await safeAsync(() => deleteUploadedBlob(pathname));

  if (error) {
    reportFailure("A picture's upload stayed after it was read; it expires in a day", { error });
  }
}
