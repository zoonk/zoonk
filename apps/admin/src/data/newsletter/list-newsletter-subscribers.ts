import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { prisma } from "@zoonk/db";
import { type NewsletterSource } from "@zoonk/db/enums";
import { escapeLike } from "@zoonk/db/utils";

export type NewsletterFilters = { language?: string; search?: string; source?: NewsletterSource };

/** The list and its CSV read the same rows: addresses still subscribed, narrowed by the page's filters. */
function getActiveSubscriberWhere({ language, search, source }: NewsletterFilters) {
  const email = search?.trim().toLowerCase();

  return {
    ...(email && { email: { contains: escapeLike(email) } }),
    ...(language && { locale: language }),
    ...(source && { source }),
    unsubscribedAt: null,
  };
}

const SUBSCRIBER_FIELDS = { email: true, id: true, locale: true, source: true, subscribedAt: true };

const cachedListNewsletterSubscribers = cacheAdminData(
  async (
    limit: number,
    offset: number,
    language?: string,
    search?: string,
    source?: NewsletterSource,
  ) => {
    const where = getActiveSubscriberWhere({ language, search, source });

    const [subscribers, total] = await Promise.all([
      prisma.newsletterSubscriber.findMany({
        orderBy: [{ subscribedAt: "desc" }, { id: "asc" }],
        select: SUBSCRIBER_FIELDS,
        skip: offset,
        take: limit,
        where,
      }),
      prisma.newsletterSubscriber.count({ where }),
    ]);

    return { subscribers, total };
  },
);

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
    const batch = await prisma.newsletterSubscriber.findMany({
      orderBy: { id: "asc" },
      select: SUBSCRIBER_FIELDS,
      take: EXPORT_BATCH_SIZE,
      where: { ...getActiveSubscriberWhere(filters), ...(afterId && { id: { gt: afterId } }) },
    });

    yield* batch;

    if (batch.length < EXPORT_BATCH_SIZE) {
      return;
    }

    afterId = batch.at(-1)?.id;
  }
}
