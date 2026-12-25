import { sql } from "@zoonk/db";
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
    const [key, owned, name] = [column, `moved.${column}`, table].map((part) => sql.raw(part));
    const sameScope = scope ? sql.raw(`AND taken.${scope} = moved.${scope}`) : sql.empty();
    const moved = sql`${accountPrefix}::text || substr(${owned}, length(${guestPrefix}::text) + 1)`;

    // oxlint-disable-next-line no-await-in-loop -- One transaction runs one statement at a time.
    await transaction.execute(sql`
      UPDATE ${name} AS moved
      SET ${key} = ${moved}
      WHERE moved.owner_id = ${userId}::uuid
        AND starts_with(${owned}, ${guestPrefix})
        AND NOT EXISTS (
          SELECT 1 FROM ${name} AS taken
          WHERE taken.${key} = ${moved} ${sameScope}
        )`);
  }
}
