import "server-only";
import { getActiveSubscriptionFilter } from "@zoonk/auth/active-subscription";
import { db } from "@zoonk/db";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { cacheLife, cacheTag } from "next/cache";
import { PEOPLE_LIST_CACHE_TAG } from "../../cache/tags";
import { IS_PUBLIC_PERSON } from "../_utils/page-rows";
import { toPersonAddresses } from "../addresses/person-addresses";

type SearchablePerson = { language: string; updatedAt: Date; username: string };

/**
 * The people who let search engines list their page and whose page opens on Zoonk. One that opens at
 * an address of its own is in that address's sitemap.
 */
export async function listSearchablePeople({
  limit,
}: {
  limit: number;
}): Promise<SearchablePerson[]> {
  "use cache: remote";
  cacheLife("days");
  cacheTag(PEOPLE_LIST_CACHE_TAG);

  const [people, subscribers, domains] = await Promise.all([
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
    db.query.siteDomains.findMany({
      columns: { hostname: true, userId: true },
      where: { userId: { isNotNull: true }, verifiedAt: { isNotNull: true } },
    }),
  ]);

  const paying = new Set(subscribers.map(({ referenceId }) => referenceId));
  const domainOf = new Map(domains.map(({ hostname, userId }) => [userId, hostname]));

  return people.flatMap(({ id, profile, updatedAt, username }) => {
    if (!username) {
      return [];
    }

    const { open, page } = toPersonAddresses({
      domain: domainOf.get(id) ?? null,
      isSubscriber: paying.has(id),
      username,
    });

    return open === page
      ? [{ language: profile?.language ?? DEFAULT_LOCALE, updatedAt, username }]
      : [];
  });
}
