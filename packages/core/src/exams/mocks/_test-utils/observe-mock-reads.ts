import { type TransactionClient, prisma } from "@zoonk/db";
import { vi } from "vitest";

export function observeMockReads(observe: (client: TransactionClient) => () => void) {
  const restoreRoot = observe(prisma);
  const transaction = prisma.$transaction.bind(prisma);

  const transactions = vi
    .spyOn(prisma, "$transaction")
    .mockImplementation(
      async (
        callback: Parameters<typeof prisma.$transaction>[0],
        options: Parameters<typeof prisma.$transaction>[1],
      ) =>
        transaction(async (client) => {
          /** Transaction proxies inherit root methods; installing both hooks would stack them. */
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
