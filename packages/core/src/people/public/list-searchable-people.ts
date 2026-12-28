import "server-only";
import { getActiveSubscriptionFilter } from "@zoonk/auth/active-subscription";
import { db } from "@zoonk/db";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { cacheLife } from "next/cache";
import { IS_PUBLIC_PERSON } from "../_utils/page-rows";

type SearchablePerson = { language: string; updatedAt: Date; username: string };

/**
 * The people who let search engines list their page and whose page on Zoonk is the one to list: a
 * subscriber's own address is, in its own sitemap.
 */
export async function listSearchablePeople({
  limit,
}: {
  limit: number;
}): Promise<SearchablePerson[]> {
  "use cache";
  cacheLife("days");

  const [people, subscribers] = await Promise.all([
    db.query.users.findMany({
      columns: { id: true, updatedAt: true, username: true },
      limit,
      orderBy: { id: "asc" },
      where: { AND: [IS_PUBLIC_PERSON, { profile: { isSearchable: true } }] },
      with: { profile: { columns: { language: true } } },
    }),
    db.query.subscriptions.findMany({
      columns: { referenceId: true },
      where: getActiveSubscriptionFilter(new Date()),
    }),
  ]);

  const withOwnAddress = new Set(subscribers.map(({ referenceId }) => referenceId));

  return people.flatMap(({ id, profile, updatedAt, username }) =>
    username && !withOwnAddress.has(id)
      ? [{ language: profile?.language ?? DEFAULT_LOCALE, updatedAt, username }]
      : [],
  );
}
