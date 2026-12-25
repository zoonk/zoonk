import "server-only";
import { type TransactionClient, db, jsonAt } from "@zoonk/db";

export function readTestOutChange({
  db: client = db,
  goalId,
  receipt,
}: {
  db?: TransactionClient;
  goalId: string;
  receipt: string;
}) {
  return client.query.planChanges
    .findFirst({
      columns: { id: true, payload: true },
      where: {
        RAW: (row) => jsonAt(row.payload, ["testReceipt"]).eq(receipt),
        kind: "testedOut",
        plan: { goalId },
        status: "applied",
      },
    })
    .then((row) => row ?? null);
}
