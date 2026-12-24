import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { sitePageTags } from "../sites/get-site";

/** Long enough for the run its press started to have begun. */
const LOST_AFTER = 30 * MS_PER_MINUTE;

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
  const site = await tx.brandSite.findUnique({
    select: { languages: true },
    where: { organizationId },
  });

  const writes = (site?.languages ?? []).flatMap((language) =>
    productIds.map((productId) => ({ language, productId })),
  );

  const asked = { productId: { in: [...productIds] } };
  await tx.academyWrite.createMany({ data: writes, skipDuplicates: true });

  await tx.academyWrite.updateMany({
    data: { runId: null, status: "pending" },
    where: { ...asked, status: "failed" },
  });

  const owed = (await tx.academyWrite.count({ where: { ...asked, status: "pending" } })) > 0;

  if (owed && userId) {
    await oweFollowUps({
      db: tx,
      followUps: [{ input: { organizationId }, kind: "writeAcademy" }],
      userId,
    });
  }

  return owed;
}

/**
 * Internal workflow bridge. Whether something a company just added before its academy is written is
 * still being read, which its courses are to be written from too.
 */
export async function isMaterialArriving(organizationId: string): Promise<boolean> {
  const arriving = await prisma.brandDocument.count({
    where: {
      archivedAt: null,
      organization: { brandSite: { state: "draft" } },
      organizationId,
      state: { in: ["owed", "reading"] },
    },
  });

  return arriving > 0;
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
  const site = await prisma.brandSite.findUnique({
    select: { languages: true },
    where: { organizationId, removedAt: null, state: { in: ["draft", "ready"] } },
  });

  const [main, ...others] = site?.languages ?? [];

  if (!main) {
    return [];
  }

  const where = {
    OR: [{ status: "pending" as const }, { runId, status: "running" as const }],
    language: wants === "main" ? main : { in: others },
    product: {
      archivedAt: null,
      organizationId,
      ...(wants === "others" && {
        academyWrites: { some: { language: main, status: "completed" as const } },
      }),
    },
  };

  const taken = await prisma.academyWrite.updateManyAndReturn({
    data: { runId, status: "running" },
    where,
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

/** Internal workflow bridge. A page open now stops waiting for more. */
export async function endAcademyWork({
  language,
  organizationId,
  runId,
  status,
}: {
  language: string;
  organizationId: string;
  runId: string;
  status: "completed" | "failed";
}): Promise<void> {
  await prisma.academyWrite.updateMany({
    data: { status },
    where: { language, runId, status: "running" },
  });

  revalidateCourseContent(sitePageTags(organizationId));
}

/**
 * Internal workflow bridge for the daily sweep: companies whose courses are still owed, because the
 * start was lost or its run was cut off. One that failed waits until someone asks again.
 */
export async function listOwedAcademies(now = new Date()): Promise<string[]> {
  await prisma.academyWrite.updateMany({
    data: { runId: null, status: "pending" },
    where: { status: "running", updatedAt: { lt: new Date(now.getTime() - MS_PER_DAY) } },
  });

  const owed = await prisma.organization.findMany({
    select: { id: true },
    where: {
      brandSite: { removedAt: null, state: { in: ["draft", "ready"] } },
      products: {
        some: {
          academyWrites: {
            some: { status: "pending", updatedAt: { lt: new Date(now.getTime() - LOST_AFTER) } },
          },
          archivedAt: null,
        },
      },
    },
  });

  return owed.map((organization) => organization.id);
}
