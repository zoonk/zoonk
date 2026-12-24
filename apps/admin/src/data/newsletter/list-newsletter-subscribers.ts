import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { countRows, likePattern, prisma } from "@zoonk/db";
import { type NewsletterSource } from "@zoonk/db/enums";

export type NewsletterFilters = { language?: string; search?: string; source?: NewsletterSource };

/** The list and its CSV read the same rows: addresses still subscribed, narrowed by the page's filters. */
function activeSubscribers({ language, search, source }: NewsletterFilters) {
  const email = search?.trim().toLowerCase();

  return prisma.orm.public.NewsletterSubscriber.where({ unsubscribedAt: null })
    .with(
      (subscribers) =>
        email && subscribers.where((row) => row.email.like(likePattern.contains(email))),
    )
    .with((subscribers) => language && subscribers.where({ locale: language }))
    .with((subscribers) => source && subscribers.where({ source }));
}

const SUBSCRIBER_FIELDS = ["email", "id", "locale", "source", "subscribedAt"] as const;

const cachedListNewsletterSubscribers = cacheAdminData(
  async (
    limit: number,
    offset: number,
    language?: string,
    search?: string,
    source?: NewsletterSource,
  ) => {
    const matching = activeSubscribers({ language, search, source });

    const [subscribers, total] = await Promise.all([
      matching
        .orderBy([(row) => row.subscribedAt.desc(), (row) => row.id.asc()])
        .offset(offset)
        .limit(limit)
        .select(...SUBSCRIBER_FIELDS)
        .all(),
      countRows(matching),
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

async function readExportBatch(filters: NewsletterFilters, afterId?: string) {
  return activeSubscribers(filters)
    .with((subscribers) => afterId && subscribers.where((row) => row.id.gt(afterId)))
    .orderBy((row) => row.id.asc())
    .limit(EXPORT_BATCH_SIZE)
    .select(...SUBSCRIBER_FIELDS)
    .all();
}

/**
 * Every row the list shows across all its pages, read in id order a batch at a time. It runs while
 * the CSV streams, after the request's own scope has ended, so the export route checks staff access
 * before it starts instead of each batch.
 */
export async function* readNewsletterSubscribersForExport(filters: NewsletterFilters) {
  let afterId: string | undefined;

  while (true) {
    // oxlint-disable-next-line no-await-in-loop -- each batch starts after the last one's id
    const batch = await readExportBatch(filters, afterId);

    yield* batch;

    if (batch.length < EXPORT_BATCH_SIZE) {
      return;
    }

    afterId = batch.at(-1)?.id;
  }
}
