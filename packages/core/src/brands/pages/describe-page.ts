import "server-only";
import { createHash } from "node:crypto";
import { prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { claimGuestSpend } from "../../entitlements/_utils/guest-spend-budget";
import { findOwnSources } from "../../library/sources/own-sources";
import { getBrandActor } from "../_utils/brand-actor";
import { getRequestSite, sitePageTags } from "../sites/get-site";
import { sourceKey } from "./generation";
import { PAGE_MICROS, type PageJob } from "./request-page";

const MAX_WORDS = 2000;
const MAX_CHARACTERS = 60_000;

type Description = { sourceIds: string[]; words: string };

export type DescribePageResult =
  | { job: PageJob; status: "accepted" }
  | { status: "invalid" | "limited" | "notFound" };

async function readDescription({
  organizationId,
  sourceIds,
  userId,
  words,
}: Description & { organizationId: string; userId: string }): Promise<string> {
  const own = await findOwnSources({ organizationId, origin: "upload", sourceIds, userId });

  const files = await prisma.source.findMany({
    select: { extractedText: true },
    where: { id: { in: own.resolved } },
  });

  return [words.trim().slice(0, MAX_WORDS), ...files.map((file) => file.extractedText ?? "")]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, MAX_CHARACTERS);
}

/**
 * What a company says about itself when its website couldn't be read: a sentence, or a file. The page
 * is then written from that, so only its proven team can say it: anyone else's words would speak in
 * the company's name, and would decide what kind of site it is.
 */
export async function describeBrandPage(description: Description): Promise<DescribePageResult> {
  const site = await getRequestSite();

  if (site?.state !== "unreadable" || !site.claimed) {
    return { status: "notFound" };
  }

  const actor = await getBrandActor({ organizationId: site.organizationId, role: "admin" });

  if (actor.status !== "ready") {
    return { status: "notFound" };
  }

  const text = await readDescription({
    ...description,
    organizationId: site.organizationId,
    userId: actor.userId,
  });

  if (!text) {
    return { status: "invalid" };
  }

  const { organizationId } = site;
  const language = site.languages[0] ?? "en";
  const identityKey = sourceKey(organizationId);
  const now = new Date();

  const result = await prisma.$transaction(async (tx): Promise<DescribePageResult> => {
    // Two presses start one page: only the first still finds it unreadable.
    const { count } = await tx.brandSite.updateMany({
      data: { runId: null, siteKind: null, state: "reading" },
      where: {
        claimedAt: { not: null },
        organization: {
          members: { some: { role: { in: ["admin", "owner"] }, userId: actor.userId } },
        },
        organizationId,
        removedAt: null,
        state: "unreadable",
      },
    });

    if (count === 0) {
      return { status: "notFound" };
    }

    if (!(await claimGuestSpend({ costMicros: PAGE_MICROS, now, transaction: tx }))) {
      await tx.brandSite.updateMany({
        data: { state: "unreadable" },
        where: { organizationId, state: "reading" },
      });

      return { status: "limited" };
    }

    const written = {
      contentHash: createHash("sha256").update(text).digest("hex"),
      extractedText: text,
      fetchedAt: now,
      readState: "read",
    } as const;

    await tx.source.upsert({
      create: {
        ...written,
        identityKey,
        kind: "official",
        language,
        title: site.name,
        url: `https://${site.website}/`,
      },
      update: written,
      where: { languageIdentity: { identityKey, language } },
    });

    return { job: { language, organizationId }, status: "accepted" };
  });

  if (result.status === "accepted") {
    revalidateCourseContent(sitePageTags(organizationId));
  }

  return result;
}
