import { executeSql, sql, sqlName } from "@zoonk/db";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { type GuestLinkContext } from "./merge-keyed-rows";

/** Each table whose private rows carry their owner in a unique key, and the columns that key is unique with. */
const OWNER_KEYS = [
  { column: "identity_key", table: "skills", with: "language" },
  { column: "identity_key", table: "library_chapters", with: "language" },
  { column: "identity_key", table: "library_lessons", with: "language" },
  { column: "identity_key", table: "mind_maps", with: "language" },
  { column: "identity_key", table: "sources", with: "language" },
  { column: "identity_key", table: "exam_blueprints", with: "language" },
  { column: "reuse_key", table: "media_assets", with: null },
] as const;

/**
 * A private row's key names its owner, so the account's next request for the same thing (the same
 * map, the same upload) finds the guest's row instead of paying for another. A key the account
 * already holds stays the account's, whose own row answers that request.
 */
export async function movePrivateKeys({ guestUserId, transaction, userId }: GuestLinkContext) {
  const guestPrefix = scopeIdentityKey({ key: "", ownerId: guestUserId });
  const accountPrefix = scopeIdentityKey({ key: "", ownerId: userId });

  for (const { column, table, with: scope } of OWNER_KEYS) {
    const key = sqlName(column);
    const rows = sqlName(table);
    const sameScope = scope ? sql`AND taken.${sqlName(scope)} = moved.${sqlName(scope)}` : sql``;
    const newKey = sql`${accountPrefix}::text || substr(moved.${key}, length(${guestPrefix}::text) + 1)`;

    // oxlint-disable-next-line no-await-in-loop -- One transaction runs one statement at a time.
    await executeSql(
      sql`UPDATE ${rows} AS moved
      SET ${key} = ${newKey}
      WHERE moved.owner_id = ${userId}::uuid
        AND starts_with(moved.${key}, ${guestPrefix}::text)
        AND NOT EXISTS (
          SELECT 1 FROM ${rows} AS taken
          WHERE taken.${key} = ${newKey} ${sameScope}
        )`,
      transaction,
    );
  }
}
