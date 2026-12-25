import "server-only";
import { createHash } from "node:crypto";
import { db, matching, tables } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { findOwnSources } from "../../library/sources/own-sources";
import { getBrandActor } from "../_utils/brand-actor";
import { countOnceToday } from "../_utils/daily-count";
import { getRequestTeamSite, sitePageTags } from "../sites/get-site";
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

  const files = await db.query.sources.findMany({
    columns: { extractedText: true },
    where: { id: { in: [...own.resolved] } },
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
  const site = await getRequestTeamSite();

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

  const result = await db.transaction(async (tx): Promise<DescribePageResult> => {
    // Two presses start one page: only the first still finds it unreadable.
    const count =
      (
        await tx
          .update(tables.brandSites)
          .set({ runId: null, siteKind: null, state: "reading" })
          .where(
            matching.brandSites({
              claimedAt: { isNotNull: true },
              organization: { members: { role: { in: ["admin", "owner"] }, userId: actor.userId } },
              organizationId,
              removedAt: { isNull: true },
              state: "unreadable",
            }),
          )
      ).rowCount ?? 0;

    if (count === 0) {
      return { status: "notFound" };
    }

    const canWrite = await countOnceToday(tx, {
      key: `brand-description:${organizationId}`,
      limit: MAX_DAILY_DESCRIPTIONS,
    });

    if (!canWrite) {
      await tx
        .update(tables.brandSites)
        .set({ state: "unreadable" })
        .where(matching.brandSites({ organizationId, state: "reading" }));

      return { status: "limited" };
    }

    const written = {
      contentHash: createHash("sha256").update(text).digest("hex"),
      extractedText: text,
      fetchedAt: now,
      readState: "read",
    } as const;

    await tx
      .insert(tables.sources)
      .values({
        ...written,
        identityKey,
        kind: "official",
        language,
        title: site.name,
        url: `https://${site.website}/`,
      })
      .onConflictDoUpdate({
        set: written,
        target: [tables.sources.language, tables.sources.identityKey],
      });

    return { job: { language, organizationId }, status: "accepted" };
  });

  if (result.status === "accepted") {
    revalidateCourseContent(sitePageTags(organizationId));
  }

  return result;
}
