import "server-only";
import { type Filter, type TransactionClient, db, matching, sql, tables } from "@zoonk/db";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { countOnceToday } from "../_utils/daily-count";
import { OPEN_ZOONK_COURSE } from "../directory/_utils/zoonk-courses";
import { getPublicBrandWhere } from "../directory/list-brands";
import { PRODUCT_ORDER } from "../products/product-order";
import { findBrandSubscription } from "../sites/subscription";

/** After this many runs a flaw no retry fixes stops costing a call a day. */
export const MAX_ATTEMPTS = 3;
/** Brands a daily sweep starts, so the pages from before topics are written over some weeks. */
const BRANDS_PER_SWEEP = 25;
/** Products one run writes about. A brand with more goes on the next day. */
const PRODUCTS_PER_RUN = 8;
/** Pictures one run draws, a whole page of most companies. A page with more goes on the next day. */
const PICTURES_PER_RUN = 12;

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
  OR: [PLACED_COURSE, OPEN_ZOONK_COURSE],
  brandTopicId: { isNull: true },
} satisfies Filter<"courses">;

/** A course to put on one, or a topic that may lack its name in a language the page got. */
const OWED_TOPICS = {
  OR: [{ courses: UNFILED_COURSE }, { brandTopics: true }],
  topicAttempts: { lt: MAX_ATTEMPTS },
  topicsOwedAt: { isNotNull: true },
} satisfies Filter<"organizations">;

/** Its courses are being written, pictures and all. */
const WRITING = {
  academyWrites: { status: { in: ["pending", "running"] } },
} satisfies Filter<"products">;

/**
 * Its uses say which topics teach them, and they're written once, so it waits for its courses to be
 * written and for the page's topics, unless those failed too often.
 */
const OWED_PRODUCT = {
  NOT: { OR: [WRITING, { organization: OWED_TOPICS }] },
  archivedAt: { isNull: true },
  wordAttempts: { lt: MAX_ATTEMPTS },
  wordsOwedAt: { isNotNull: true },
} satisfies Filter<"products">;

/** A course on the page whose card has no picture. Every language shows its original's. */
const OWED_PICTURE = {
  academyCourse: {
    hiddenAt: { isNull: true },
    kind: { isNotNull: true },
    originalId: { isNull: true },
    pictureAttempts: { lt: MAX_ATTEMPTS },
    product: { NOT: WRITING, archivedAt: { isNull: true } },
  },
  archivedAt: { isNull: true },
  imageUrl: { isNull: true },
} satisfies Filter<"courses">;

/**
 * Past what a page needs in a day, however often its company adds and removes things. What a day has
 * no room for waits for the next.
 */
const MAX_DAILY_TAKES = { paid: 40, unpaid: 6 };

async function hasRoomToday(
  tx: TransactionClient,
  { organizationId, work }: { organizationId: string; work: "pictures" | "words" },
): Promise<boolean> {
  await lockBrandProducts(tx, organizationId);
  const subscription = await findBrandSubscription({ db: tx, organizationId });

  return countOnceToday(tx, {
    key: `brand-${work}:${organizationId}`,
    limit: subscription ? MAX_DAILY_TAKES.paid : MAX_DAILY_TAKES.unpaid,
  });
}

/** Counts a run before it calls a model, so one that's cut off counts too. Null when nothing's owed. */
export async function takeTopics(organizationId: string): Promise<Date | null> {
  const where = { ...OWED_TOPICS, id: organizationId } satisfies Filter<"organizations">;

  return db.transaction(async (tx) => {
    const owes = (await tx.$count(tables.organizations, matching.organizations(where))) > 0;

    if (!owes || !(await hasRoomToday(tx, { organizationId, work: "words" }))) {
      return null;
    }

    const [taken] = await tx
      .update(tables.organizations)
      .set({ topicAttempts: sql`${tables.organizations.topicAttempts} + 1` })
      .where(matching.organizations(where))
      .returning({ owedAt: tables.organizations.topicsOwedAt });

    return taken?.owedAt ?? null;
  });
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
  return db.transaction(async (tx) => {
    const owed = await tx.query.products.findMany({
      columns: { id: true },
      limit: PRODUCTS_PER_RUN,
      orderBy: PRODUCT_ORDER,
      where: { ...OWED_PRODUCT, organizationId },
    });

    if (owed.length === 0 || !(await hasRoomToday(tx, { organizationId, work: "words" }))) {
      return [];
    }

    const taken = await tx
      .update(tables.products)
      .set({ wordAttempts: sql`${tables.products.wordAttempts} + 1` })
      .where(matching.products({ ...OWED_PRODUCT, id: { in: owed.map(({ id }) => id) } }))
      .returning({ owedAt: tables.products.wordsOwedAt, productId: tables.products.id });

    return taken.flatMap(({ owedAt, productId }) => (owedAt ? [{ owedAt, productId }] : []));
  });
}

export async function settleProduct({ owedAt, productId }: OwedProduct): Promise<void> {
  await db
    .update(tables.products)
    .set({ wordAttempts: 0, wordsOwedAt: null })
    .where(matching.products({ id: productId, wordsOwedAt: { eq: owedAt } }));
}

/** Counts a try before anything is drawn, so a picture that keeps failing stops costing. */
export async function takePictures(organizationId: string): Promise<string[]> {
  return db.transaction(async (tx) => {
    const owed = await tx.query.courses.findMany({
      columns: { id: true },
      limit: PICTURES_PER_RUN,
      orderBy: { id: "asc" },
      where: { ...OWED_PICTURE, organizationId },
    });

    if (owed.length === 0 || !(await hasRoomToday(tx, { organizationId, work: "pictures" }))) {
      return [];
    }

    const ids = owed.map(({ id }) => id);

    await tx
      .update(tables.academyCourses)
      .set({ pictureAttempts: sql`${tables.academyCourses.pictureAttempts} + 1` })
      .where(matching.academyCourses({ courseId: { in: ids } }));

    return ids;
  });
}

/**
 * Internal workflow bridge for the daily sweep: brands anyone can open, or that a company is getting
 * ready, whose page still lacks words or a picture. The ones companies run come first.
 */
export async function listBrandsOwedWords(): Promise<string[]> {
  const owes = {
    OR: [
      OWED_TOPICS,
      { products: OWED_PRODUCT },
      { courses: OWED_PICTURE },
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
