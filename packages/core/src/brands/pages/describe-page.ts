import "server-only";
import { createHash } from "node:crypto";
import { and, newSource, prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { findOwnSources } from "../../library/sources/own-sources";
import { getBrandActor } from "../_utils/brand-actor";
import { countOnceToday } from "../_utils/daily-count";
import { getRequestSite, sitePageTags } from "../sites/get-site";
import { sourceKey } from "./generation";
import { type PageJob } from "./request-page";

const MAX_WORDS = 2000;
const MAX_CHARACTERS = 60_000;
/** The company's own, so nobody else asking for pages keeps a proven team from having theirs. */
const MAX_DAILY_DESCRIPTIONS = 5;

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

  const files = await prisma.orm.public.Source.where((row) => row.id.in(own.resolved))
    .select("extractedText")
    .all();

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

  const result = await prisma.transaction(async (tx): Promise<DescribePageResult> => {
    // Two presses start one page: only the first still finds it unreadable.
    const count = await tx.orm.public.BrandSite.where((row) =>
      and(
        row.claimedAt.isNotNull(),
        row.organization.some((organization) =>
          organization.members.some((member) =>
            and(member.role.in(["admin", "owner"]), member.userId.eq(actor.userId)),
          ),
        ),
        row.organizationId.eq(organizationId),
        row.removedAt.isNull(),
        row.state.eq("unreadable"),
      ),
    ).updateAndCount({ runId: null, siteKind: null, state: "reading" });

    if (count === 0) {
      return { status: "notFound" };
    }

    const canWrite = await countOnceToday(tx, {
      key: `brand-description:${organizationId}`,
      limit: MAX_DAILY_DESCRIPTIONS,
    });

    if (!canWrite) {
      await tx.orm.public.BrandSite.where({ organizationId, state: "reading" }).updateAndCount({
        state: "unreadable",
      });

      return { status: "limited" };
    }

    const written = {
      contentHash: createHash("sha256").update(text).digest("hex"),
      extractedText: text,
      fetchedAt: now,
      readState: "read",
    } as const;

    await tx.orm.public.Source.upsert({
      conflictOn: ["language", "identityKey"],
      create: newSource({
        ...written,
        identityKey,
        kind: "official",
        language,
        title: site.name,
        url: `https://${site.website}/`,
      }),
      update: written,
    });

    return { job: { language, organizationId }, status: "accepted" };
  });

  if (result.status === "accepted") {
    revalidateCourseContent(sitePageTags(organizationId));
  }

  return result;
}
