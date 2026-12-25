import "server-only";
import { type Filter, type TransactionClient, db, matching, tables } from "@zoonk/db";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { countOnceToday } from "../_utils/daily-count";
import { sitePageTags } from "../sites/get-site";
import { findBrandSubscription } from "../sites/subscription";
import { LISTED_COURSE } from "./listed-course";

/** Long enough for the run its press started to have begun. */
const LOST_AFTER = 30 * MS_PER_MINUTE;
/** Runs in a day, past what a company adds in one. Without a plan each is ours to pay for. */
const MAX_DAILY_WRITINGS = { paid: 20, unpaid: 3 };

/**
 * Counts a run when it first takes work, however its products came to be owed: taken and undone one
 * at a time, or failed and asked for again. What a day has no room for waits for the next.
 */
async function claimWriting(
  tx: TransactionClient,
  { isPaid, organizationId, runId }: { isPaid: boolean; organizationId: string; runId: string },
): Promise<boolean> {
  const isCounted = await tx.$count(
    tables.academyWrites,
    matching.academyWrites({ product: { organizationId }, runId }),
  );

  if (isCounted > 0) {
    return true;
  }

  return countOnceToday(tx, {
    key: `academy-writing:${organizationId}`,
    limit: isPaid ? MAX_DAILY_WRITINGS.paid : MAX_DAILY_WRITINGS.unpaid,
  });
}

/**
 * Has a run look at what an academy still needs: the courses it's owed or, once they're there, its
 * first lesson.
 */
export async function askForAcademy(
  tx: TransactionClient,
  { organizationId, userId }: { organizationId: string; userId: string },
): Promise<void> {
  await oweFollowUps({
    db: tx,
    followUps: [{ input: { organizationId }, kind: "writeAcademy" }],
    userId,
  });
}

/**
 * Owes these products their courses, in every language the page has, in the write that puts them on
 * it. One whose courses are written, or being written, owes nothing, however often it's taken and
 * undone, and one whose writing failed is tried again. `userId` is who asked; without one, the run
 * that saved the products starts the writing itself. Says whether anything is owed.
 */
export async function oweAcademy(
  tx: TransactionClient,
  {
    organizationId,
    productIds,
    userId,
  }: { organizationId: string; productIds: readonly string[]; userId?: string },
): Promise<boolean> {
  const site = await tx.query.brandSites.findFirst({
    columns: { languages: true },
    where: { organizationId },
  });

  const writes = (site?.languages ?? []).flatMap((language) =>
    productIds.map((productId) => ({ language, productId })),
  );

  const asked = { productId: { in: [...productIds] } } satisfies Filter<"academyWrites">;

  if (writes.length > 0) {
    await tx.insert(tables.academyWrites).values(writes).onConflictDoNothing();
  }

  await tx
    .update(tables.academyWrites)
    .set({ runId: null, status: "pending" })
    .where(matching.academyWrites({ ...asked, status: "failed" }));

  const owed =
    (await tx.$count(
      tables.academyWrites,
      matching.academyWrites({ ...asked, status: "pending" }),
    )) > 0;

  if (owed && userId) {
    await askForAcademy(tx, { organizationId, userId });
  }

  return owed;
}

/**
 * Internal workflow bridge. Whether something a company just added before its academy is written is
 * still being read, which its courses are to be written from too.
 */
export async function isMaterialArriving(organizationId: string): Promise<boolean> {
  const arriving = await db.$count(
    tables.brandDocuments,
    matching.brandDocuments({
      archivedAt: { isNull: true },
      organization: { brandSite: { state: "draft" } },
      organizationId,
      state: { in: ["owed", "reading"] },
    }),
  );

  return arriving > 0;
}

/** Owes every language the page has now the courses of each product that has any. */
export async function owePageAcademy(
  tx: TransactionClient,
  { organizationId, userId }: { organizationId: string; userId?: string },
): Promise<void> {
  const products = await tx.query.products.findMany({
    columns: { id: true },
    where: { academyWrites: true, archivedAt: { isNull: true }, organizationId },
  });

  await oweAcademy(tx, { organizationId, productIds: products.map(({ id }) => id), userId });
}

export type AcademyWork = { language: string; productIds: string[] };

/**
 * Internal workflow bridge. Takes everything the page is owed in one language, for this run alone:
 * a retried step finds what it took. Null when nothing is.
 */
export async function takeAcademyWork({
  organizationId,
  runId,
  wants,
}: {
  organizationId: string;
  runId: string;
  /** The page's main language is written, and any other is translated from it once it is. */
  wants: "main" | "others";
}): Promise<AcademyWork[]> {
  const [site, subscription] = await Promise.all([
    db.query.brandSites.findFirst({
      columns: { languages: true },
      where: { organizationId, removedAt: { isNull: true }, state: { in: ["draft", "ready"] } },
    }),
    findBrandSubscription({ organizationId }),
  ]);

  const [main, ...others] = site?.languages ?? [];

  if (!main) {
    return [];
  }

  const where = {
    OR: [{ status: "pending" }, { runId, status: "running" }],
    language: wants === "main" ? main : { in: others },
    product: {
      archivedAt: { isNull: true },
      organizationId,
      ...(wants === "others" && { academyWrites: { language: main, status: "completed" } }),
    },
  } satisfies Filter<"academyWrites">;

  const taken = await db.transaction(async (tx) => {
    await lockBrandProducts(tx, organizationId);
    const waits = (await tx.$count(tables.academyWrites, matching.academyWrites(where))) > 0;

    return waits &&
      (await claimWriting(tx, { isPaid: subscription !== null, organizationId, runId }))
      ? tx
          .update(tables.academyWrites)
          .set({ runId, status: "running" })
          .where(matching.academyWrites(where))
          .returning()
      : [];
  });

  // A page open now learns that its courses are on their way.
  if (taken.length > 0) {
    revalidateCourseContent(sitePageTags(organizationId));
  }

  return [...Map.groupBy(taken, (write) => write.language)].map(([language, writes]) => ({
    language,
    productIds: writes.map((write) => write.productId),
  }));
}

/**
 * Internal workflow bridge. A page open now stops waiting for more. A product taken off the page
 * before its courses were written is owed them still, for when it comes back. Writing that left the
 * page with nothing to open failed, so asking again writes it.
 */
export async function endAcademyWork({
  language,
  organizationId,
  productIds,
  runId,
}: {
  language: string;
  organizationId: string;
  /** The products it finished; null when it failed. */
  productIds: readonly string[] | null;
  runId: string;
}): Promise<void> {
  const mine = { language, runId, status: "running" } satisfies Filter<"academyWrites">;

  const courses = await db.$count(
    tables.academyCourses,
    matching.academyCourses({ AND: [LISTED_COURSE, { course: { organizationId } }] }),
  );

  await db.transaction(async (tx) => {
    await tx
      .update(tables.academyWrites)
      .set({ status: productIds && courses > 0 ? "completed" : "failed" })
      .where(
        matching.academyWrites({
          ...mine,
          ...(productIds && { productId: { in: [...productIds] } }),
        }),
      );

    await tx
      .update(tables.academyWrites)
      .set({ runId: null, status: "pending" })
      .where(matching.academyWrites(mine));
  });

  revalidateCourseContent(sitePageTags(organizationId));
}

/**
 * Internal workflow bridge for the daily sweep: companies whose courses are still owed, because the
 * start was lost or its run was cut off. One that failed waits until someone asks again.
 */
export async function listOwedAcademies(now = new Date()): Promise<string[]> {
  await db
    .update(tables.academyWrites)
    .set({ runId: null, status: "pending" })
    .where(
      matching.academyWrites({
        status: "running",
        updatedAt: { lt: new Date(now.getTime() - MS_PER_DAY) },
      }),
    );

  const owed = await db.query.organizations.findMany({
    columns: { id: true },
    where: {
      brandSite: { removedAt: { isNull: true }, state: { in: ["draft", "ready"] } },
      products: {
        academyWrites: {
          status: "pending",
          updatedAt: { lt: new Date(now.getTime() - LOST_AFTER) },
        },
        archivedAt: { isNull: true },
      },
    },
  });

  return owed.map((organization) => organization.id);
}
