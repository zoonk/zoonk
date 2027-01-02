import "server-only";
import { type TransactionClient, db, eq, matching, tables } from "@zoonk/db";

/** Every signed contract and invoice of a customer, also of payments nobody asks for anymore. */
export async function listContractFiles(organizationId: string): Promise<string[]> {
  const contracts = await db.query.organizationContracts.findMany({
    columns: { fileUrl: true },
    where: { organizationId },
    with: { payments: { columns: { fileUrl: true } } },
  });

  return contracts
    .flatMap(({ fileUrl, payments }) => [fileUrl, ...payments.map((payment) => payment.fileUrl)])
    .filter((path) => path !== null);
}

/**
 * What was paid stays for our own books, without a name, a phone or a file of anyone's. Whether there's anything to
 * keep.
 */
export async function forgetSigner(
  tx: TransactionClient,
  organizationId: string,
): Promise<"empty" | "kept"> {
  await tx
    .update(tables.contractPayments)
    .set({ fileName: null, fileUrl: null })
    .where(matching.contractPayments({ contract: { organizationId } }));

  const { rowCount } = await tx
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

  return rowCount ? "kept" : "empty";
}
