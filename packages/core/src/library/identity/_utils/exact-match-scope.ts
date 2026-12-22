import { type LibraryVisibility, type Sql, sql } from "@zoonk/db";
import { type ContentOwner, LIBRARY_OWNER } from "../../_utils/content-organization";

export function isInRequestScope({
  contentOwner = LIBRARY_OWNER,
  ownerId,
  row,
}: {
  contentOwner?: ContentOwner;
  ownerId: string | null | undefined;
  row: { organizationId: string | null; ownerId: string | null; visibility: LibraryVisibility };
}): boolean {
  if (row.organizationId !== contentOwner.organizationId) {
    return false;
  }

  if (ownerId) {
    return row.visibility === "private" && row.ownerId === ownerId;
  }

  return row.visibility === "public" || (contentOwner.teamOnly && row.ownerId === null);
}

/** `isInRequestScope`'s visibility for a search, which only shared requests run. */
export function toSharedRowsSql({
  contentOwner,
  row,
}: {
  contentOwner: ContentOwner;
  row: Sql;
}): Sql {
  return contentOwner.teamOnly
    ? sql`(${row}.visibility = 'public' OR ${row}.owner_id IS NULL)`
    : sql`${row}.visibility = 'public'`;
}
