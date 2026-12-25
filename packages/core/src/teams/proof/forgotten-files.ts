import "server-only";
import { db, foundRow, sql, tables } from "@zoonk/db";
import { deleteStoredFiles } from "../../files/delete-stored-files";
import { matching } from "../access/matching";
import { type SystemDb, systemDb } from "../access/system-db";

/** In the write that forgets what they belong to, before it holds any of its rows. */
export async function forgetFiles(client: SystemDb, files: readonly string[]): Promise<void> {
  if (files.length > 0) {
    const { filesToRemove } = tables.teamsCompanies;

    await client
      .update(tables.teamsCompanies)
      .set({ filesToRemove: sql`${filesToRemove} || ${sql.param([...files])}::text[]` });
  }
}

/** After the write that forgot them. What couldn't go is there the next morning, and one that's gone goes again. */
export async function removeForgottenFiles(organizationId: string): Promise<void> {
  const client = systemDb(db, organizationId);

  const { filesToRemove } = foundRow(
    await client.query.teamsCompanies.findFirst({ columns: { filesToRemove: true } }),
  );

  if (filesToRemove.length === 0) {
    return;
  }

  await deleteStoredFiles(filesToRemove);

  await client
    .update(tables.teamsCompanies)
    .set({ filesToRemove: [] })
    .where(matching.teamsCompanies({ filesToRemove: { eq: filesToRemove } }));
}
