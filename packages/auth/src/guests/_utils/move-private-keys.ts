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
    const sameScope = scope ? `AND taken.${scope} = moved.${scope}` : "";

    // oxlint-disable-next-line no-await-in-loop -- One transaction runs one statement at a time.
    await transaction.$executeRawUnsafe(
      `UPDATE ${table} AS moved
      SET ${column} = $2 || substr(moved.${column}, length($1) + 1)
      WHERE moved.owner_id = $3::uuid
        AND starts_with(moved.${column}, $1)
        AND NOT EXISTS (
          SELECT 1 FROM ${table} AS taken
          WHERE taken.${column} = $2 || substr(moved.${column}, length($1) + 1) ${sameScope}
        )`,
      guestPrefix,
      accountPrefix,
      userId,
    );
  }
}
