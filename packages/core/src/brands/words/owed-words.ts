import "server-only";
import { type Filter, type TransactionClient, asc, db, matching, sql, tables } from "@zoonk/db";
import { getZoonkCourseWhere } from "../directory/_utils/zoonk-courses";
import { getPublicBrandWhere } from "../directory/list-brands";

/** After this many runs a flaw no retry fixes stops costing a call a day. */
const MAX_ATTEMPTS = 3;
/** Brands a daily sweep starts, so the pages from before topics are written over some weeks. */
const BRANDS_PER_SWEEP = 25;
/** Products one run writes about. A brand with more goes on the next day. */
const PRODUCTS_PER_RUN = 8;

/** A company's own courses that have a place on its page, a hidden one too, since it can come back. */
export const PLACED_COURSE = {
  academyCourse: {
    kind: { isNotNull: true },
    originalId: { isNull: true },
    product: { archivedAt: { isNull: true } },
  },
  archivedAt: { isNull: true },
} satisfies Filter<"courses">;

/** The courses of a brand's page that stand on no topic. A translation stands where its original does. */
export const UNFILED_COURSE = {
  OR: [PLACED_COURSE, getZoonkCourseWhere()],
  brandTopicId: { isNull: true },
} satisfies Filter<"courses">;

const OWED_TOPICS = {
  topicAttempts: { lt: MAX_ATTEMPTS },
  topicsOwedAt: { isNotNull: true },
} satisfies Filter<"organizations">;

/** One whose courses are being written waits for them, since its uses say which topics teach them. */
const OWED_PRODUCT = {
  NOT: { academyWrites: { status: { in: ["pending", "running"] } } },
  archivedAt: { isNull: true },
  wordAttempts: { lt: MAX_ATTEMPTS },
  wordsOwedAt: { isNotNull: true },
} satisfies Filter<"products">;

/** Counts a run before it calls a model, so one that's cut off counts too. Null when nothing's owed. */
export async function takeTopics(organizationId: string): Promise<Date | null> {
  const [taken] = await db
    .update(tables.organizations)
    .set({ topicAttempts: sql`${tables.organizations.topicAttempts} + 1` })
    .where(matching.organizations({ ...OWED_TOPICS, id: organizationId }))
    .returning({ owedAt: tables.organizations.topicsOwedAt });

  return taken?.owedAt ?? null;
}

/** A course added while the others were put on topics is still owed one. */
export async function settleTopics(
  tx: TransactionClient,
  { organizationId, owedAt }: { organizationId: string; owedAt: Date },
): Promise<void> {
  await tx
    .update(tables.organizations)
    .set({ topicAttempts: 0, topicsOwedAt: null })
    .where(matching.organizations({ id: organizationId, topicsOwedAt: { eq: owedAt } }));
}

export type OwedProduct = { owedAt: Date; productId: string };

export async function takeProducts(organizationId: string): Promise<OwedProduct[]> {
  const owed = await db.query.products.findMany({
    columns: { id: true },
    limit: PRODUCTS_PER_RUN,
    orderBy: (row) => [asc(row.position), asc(row.createdAt), asc(row.id)],
    where: { ...OWED_PRODUCT, organizationId },
  });

  if (owed.length === 0) {
    return [];
  }

  const taken = await db
    .update(tables.products)
    .set({ wordAttempts: sql`${tables.products.wordAttempts} + 1` })
    .where(matching.products({ ...OWED_PRODUCT, id: { in: owed.map(({ id }) => id) } }))
    .returning({ owedAt: tables.products.wordsOwedAt, productId: tables.products.id });

  return taken.flatMap(({ owedAt, productId }) => (owedAt ? [{ owedAt, productId }] : []));
}

export async function settleProduct({ owedAt, productId }: OwedProduct): Promise<void> {
  await db
    .update(tables.products)
    .set({ wordAttempts: 0, wordsOwedAt: null })
    .where(matching.products({ id: productId, wordsOwedAt: { eq: owedAt } }));
}

/**
 * Internal workflow bridge for the daily sweep: brands anyone can open, or that a company is getting
 * ready, whose page still lacks words. The ones companies run come first.
 */
export async function listBrandsOwedWords(): Promise<string[]> {
  const owes = {
    OR: [
      { ...OWED_TOPICS, courses: UNFILED_COURSE },
      { products: OWED_PRODUCT },
      { domain: { isNotNull: true }, links: { isNull: true } },
    ],
  } satisfies Filter<"organizations">;

  const list = (where: Filter<"organizations">, limit: number) =>
    db.query.organizations.findMany({
      columns: { id: true },
      limit,
      orderBy: { id: "asc" },
      where: { AND: [owes, where] },
    });

  const isRun = {
    brandSite: {
      claimedAt: { isNotNull: true },
      removedAt: { isNull: true },
      state: { in: ["draft", "ready"] },
    },
  } satisfies Filter<"organizations">;

  const run = await list(isRun, BRANDS_PER_SWEEP);

  const others =
    run.length < BRANDS_PER_SWEEP
      ? await list({ AND: [getPublicBrandWhere(), { NOT: isRun }] }, BRANDS_PER_SWEEP - run.length)
      : [];

  return [...run, ...others].map(({ id }) => id);
}
