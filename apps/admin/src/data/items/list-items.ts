import "server-only";
import { matchingAny } from "@/data/_utils/matching-any";
import { NAMED_EXAM } from "@/data/exams/_utils/named-exam";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { ITEM_PROMPT_KEYS } from "@/lib/item-label";
import { type Filter, type ItemFormat, db, desc, matching, sql, tables } from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { normalizeString } from "@zoonk/utils/string";

/** A question's own words: its `question`, or the claim a true-or-false one states. */
function promptContains(search: string) {
  return ITEM_PROMPT_KEYS.map((key): Filter<"items"> => ({
    RAW: (item) => sql`${item.content} ->> ${key}::text ILIKE ${`%${escapeLike(search)}%`}`,
  }));
}

function skillNameContains(search: string) {
  return {
    skill: { normalizedName: { like: `%${escapeLike(normalizeString(search))}%` } },
  } satisfies Filter<"items">;
}

async function cachedListItems(
  limit: number,
  offset: number,
  format?: ItemFormat,
  language?: string,
  search?: string,
) {
  "use cache: private";
  await requireAdminRouteAccess();

  const where = {
    ...(format && { format }),
    ...(language && { language }),
    ...(search ? { OR: [...promptContains(search), skillNameContains(search)] } : {}),
  } satisfies Filter<"items">;

  const [items, total] = await Promise.all([
    db.query.items.findMany({
      limit,
      offset,
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where,
      with: { examBlueprint: NAMED_EXAM, skill: { columns: { id: true, name: true } } },
    }),
    db.$count(tables.items, matchingAny(matching.items, where)),
  ]);

  return { items, total };
}

export type ListedItem = Awaited<ReturnType<typeof listItems>>["items"][number];

export async function listItems({
  format,
  language,
  limit,
  offset,
  search,
}: {
  format?: ItemFormat;
  language?: string;
  limit: number;
  offset: number;
  search?: string;
}) {
  return cachedListItems(limit, offset, format, language, search);
}
