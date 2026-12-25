import { randomUUID } from "node:crypto";
import { db, foundRow, tables } from "@zoonk/db";

const APPLE_PROVIDER_ID = "apple";

export function appleAccountFixture({
  accountId = `apple-${randomUUID()}`,
  userId,
}: {
  accountId?: string;
  userId: string;
}) {
  return db
    .insert(tables.accounts)
    .values({ accountId, id: randomUUID(), providerId: APPLE_PROVIDER_ID, userId })
    .returning()
    .then(foundRow);
}
