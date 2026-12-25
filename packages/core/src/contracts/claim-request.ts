import "server-only";
import { type ContractProduct, type TransactionClient, matching, tables } from "@zoonk/db";

/** Somebody we didn't know asked to talk, and is this customer now. It throws when another one has it already. */
export async function claimRequest(
  tx: TransactionClient,
  {
    organizationId,
    product,
    requestId,
  }: { organizationId: string; product: ContractProduct; requestId: string },
): Promise<void> {
  const count =
    (
      await tx
        .update(tables.organizationContracts)
        .set({ organizationId })
        .where(
          matching.organizationContracts({
            id: requestId,
            organizationId: { isNull: true },
            product,
            state: "asked",
          }),
        )
    ).rowCount ?? 0;

  if (count === 0) {
    throw new Error("The request this customer answers was already settled");
  }
}
