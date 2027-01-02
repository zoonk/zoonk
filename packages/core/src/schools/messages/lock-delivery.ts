import "server-only";
import { sql } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";

/** One adult's copy, held until the transaction ends, so whatever happens to it takes turns. */
export async function lockDelivery(db: SchoolsDb, deliveryId: string): Promise<void> {
  await db.execute(
    sql`SELECT id FROM message_deliveries WHERE id = ${deliveryId}::uuid FOR UPDATE`,
  );
}
