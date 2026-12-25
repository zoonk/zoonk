import { type TransactionClient, db } from "@zoonk/db";
import { vi } from "vitest";

export function observeMockReads(observe: (client: TransactionClient) => () => void) {
  const restoreRoot = observe(db);
  const transaction = db.transaction.bind(db);

  const transactions = vi
    .spyOn(db, "transaction")
    .mockImplementation(
      async (
        callback: Parameters<typeof db.transaction>[0],
        options: Parameters<typeof db.transaction>[1],
      ) =>
        transaction(async (client) => {
          /** The transaction's own reads are the ones to race, so the root's stop waiting. */
          restoreRoot();
          const restore = observe(client);

          try {
            return await callback(client);
          } finally {
            restore();
          }
        }, options),
    );

  return () => {
    transactions.mockRestore();
    restoreRoot();
  };
}
