import "server-only";
import { prisma } from "@zoonk/db";
import { deleteStoredFiles } from "../../files/delete-stored-files";
import { type SystemDb, systemDb } from "../access/system-db";

/** In the write that forgets what they belong to, before it holds any of its rows. */
export async function forgetFiles(db: SystemDb, files: readonly string[]): Promise<void> {
  if (files.length > 0) {
    await db.teamsCompany.updateMany({ data: { filesToRemove: { push: [...files] } }, where: {} });
  }
}

/** After the write that forgot them. What couldn't go is there the next morning, and one that's gone goes again. */
export async function removeForgottenFiles(organizationId: string): Promise<void> {
  const db = systemDb(prisma, organizationId);

  const { filesToRemove } = await db.teamsCompany.findFirstOrThrow({
    select: { filesToRemove: true },
  });

  if (filesToRemove.length === 0) {
    return;
  }

  await deleteStoredFiles(filesToRemove);

  await db.teamsCompany.updateMany({
    data: { filesToRemove: [] },
    where: { filesToRemove: { equals: filesToRemove } },
  });
}
