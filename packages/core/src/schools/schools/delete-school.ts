import "server-only";
import { type TransactionClient, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { isUuid } from "@zoonk/utils/uuid";
import { type OwnerDb, actAsOwner, deleteAsOwner } from "../data/as-owner";
import { DELETED_IN_ORDER } from "./deleted-in-order";

/** What was paid stays for our own books, without a name, a phone or a file of anyone's. */
async function settleContracts(tx: TransactionClient, organizationId: string): Promise<void> {
  await tx
    .update(tables.contractPayments)
    .set({ fileName: null, fileUrl: null })
    .where(matching.contractPayments({ contract: { organizationId } }));

  await tx
    .update(tables.organizationContracts)
    .set({
      askedFor: null,
      contactEmail: null,
      contactName: null,
      contactPhone: null,
      contactRole: null,
      fileName: null,
      fileUrl: null,
      notes: null,
    })
    .where(eq(tables.organizationContracts.organizationId, organizationId));
}

/** The name that signed or paid stays with what it paid. One that never did leaves nothing. */
async function deleteOrganization(tx: TransactionClient, id: string): Promise<void> {
  const contracts = await tx.$count(
    tables.organizationContracts,
    eq(tables.organizationContracts.organizationId, id),
  );

  if (contracts === 0) {
    await tx
      .delete(tables.organizations)
      .where(matching.organizations({ id, stripeCustomerId: { isNull: true } }));
  }
}

/** The three parts of a deletion, each with its own rights. No row security holds this back, so each names its school. */
function toDeletion(schoolId: string) {
  if (!isUuid(schoolId) || schoolId === SHARED_LIBRARY) {
    throw new Error("A school's id is needed to delete one.");
  }

  return {
    after: async (tx: TransactionClient) => {
      foundRow(
        await tx
          .delete(tables.schools)
          .where(eq(tables.schools.id, schoolId))
          .returning({ id: tables.schools.id }),
      );

      await settleContracts(tx, schoolId);

      await deleteOrganization(tx, schoolId);
    },
    before: async (tx: TransactionClient) => {
      // Sessions and keys first, so nobody is still inside while their records go.
      await tx.delete(tables.schoolSessions).where(eq(tables.schoolSessions.schoolId, schoolId));
      await tx.delete(tables.schoolKeys).where(eq(tables.schoolKeys.schoolId, schoolId));
      await tx.delete(tables.schoolLogins).where(eq(tables.schoolLogins.schoolId, schoolId));
      await tx.delete(tables.schoolDues).where(eq(tables.schoolDues.schoolId, schoolId));

      await tx
        .delete(tables.schoolAdmissions)
        .where(eq(tables.schoolAdmissions.schoolId, schoolId));

      await tx
        .delete(tables.schoolAgreements)
        .where(eq(tables.schoolAgreements.schoolId, schoolId));
    },
    records: async (db: OwnerDb) => {
      for (const table of DELETED_IN_ORDER) {
        // oxlint-disable-next-line no-await-in-loop -- Each before what it points at.
        await db.execute(
          sql`DELETE FROM ${sql.identifier(table)} WHERE school_id = ${schoolId}::uuid`,
        );
      }
    },
  };
}

/**
 * Deletes one school and everything it holds, its history included.
 *
 * It asks nobody: whoever calls it has already checked who asked, that nothing holds the records, and that
 * its files are gone.
 */
export async function deleteSchool(schoolId: string): Promise<void> {
  const { records, ...around } = toDeletion(schoolId);
  await deleteAsOwner(records, around);
}

/** The same inside an open transaction, for one nobody ever came in to, which has no file. */
export async function deleteUnopenedSchool(tx: TransactionClient, schoolId: string): Promise<void> {
  const { after, before, records } = toDeletion(schoolId);
  await before(tx);
  await actAsOwner(tx, records);
  await after(tx);
}
