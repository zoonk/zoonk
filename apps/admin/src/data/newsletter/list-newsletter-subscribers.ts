import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { type Filter, asc, db, desc, matching, tables } from "@zoonk/db";
import { type NewsletterSource } from "@zoonk/db/enums";
import { escapeLike } from "@zoonk/db/utils";

export type NewsletterFilters = { language?: string; search?: string; source?: NewsletterSource };

/**
 * The list and its CSV read the same rows: addresses still subscribed, narrowed by the page's
 * filters. A newsletter tool sends from the CSV, so store reviewers, who can't get mail, stay out.
 */
function getActiveSubscriberWhere({ language, search, source }: NewsletterFilters) {
  const email = search?.trim().toLowerCase();

  return {
    ...(email && { email: { like: `%${escapeLike(email)}%` } }),
    ...(language && { locale: language }),
    ...(source && { source }),
    NOT: { user: { storeReviewer: true } },
    unsubscribedAt: { isNull: true },
  } satisfies Filter<"newsletterSubscribers">;
}

const SUBSCRIBER_FIELDS = {
  columns: { email: true, id: true, locale: true, source: true, subscribedAt: true },
} as const;

async function cachedListNewsletterSubscribers(
  limit: number,
  offset: number,
  language?: string,
  search?: string,
  source?: NewsletterSource,
) {
  "use cache: private";
  await requireAdminRouteAccess();

  const where = getActiveSubscriberWhere({ language, search, source });

  const [subscribers, total] = await Promise.all([
    db.query.newsletterSubscribers.findMany({
      ...SUBSCRIBER_FIELDS,
      limit,
      offset,
      orderBy: (row) => [desc(row.subscribedAt), asc(row.id)],
      where,
    }),
    db.$count(tables.newsletterSubscribers, matching.newsletterSubscribers(where)),
  ]);

  return { subscribers, total };
}

export async function listNewsletterSubscribers({
  filters,
  limit,
  offset,
}: {
  filters: NewsletterFilters;
  limit: number;
  offset: number;
}) {
  return cachedListNewsletterSubscribers(
    limit,
    offset,
    filters.language,
    filters.search,
    filters.source,
  );
}

const EXPORT_BATCH_SIZE = 1000;

/**
 * Every row the list shows across all its pages, read in id order a batch at a time. It runs while
 * the CSV streams, after the request's own scope has ended, so the export route checks staff access
 * before it starts instead of each batch.
 */
export async function* readNewsletterSubscribersForExport(filters: NewsletterFilters) {
  let afterId: string | undefined;

  while (true) {
    // oxlint-disable-next-line no-await-in-loop -- each batch starts after the last one's id
    const batch = await db.query.newsletterSubscribers.findMany({
      ...SUBSCRIBER_FIELDS,
      limit: EXPORT_BATCH_SIZE,
      orderBy: { id: "asc" },
      where: { ...getActiveSubscriberWhere(filters), ...(afterId && { id: { gt: afterId } }) },
    });

    yield* batch;

    if (batch.length < EXPORT_BATCH_SIZE) {
      return;
    }

    afterId = batch.at(-1)?.id;
  }
}
