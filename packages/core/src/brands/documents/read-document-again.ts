import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { claimSetupUse, getSourceEditor } from "../_utils/setup";
import { hasWebsiteSearchLeft } from "../websites/website-searches";
import { isWebsite } from "./contract";

/** Reads an address again now instead of waiting for its week. A file has nothing to read again. */
export async function readDocumentAgain({
  documentId,
  organizationId: asked,
}: {
  documentId: string;
  organizationId?: string;
}): Promise<
  BrandRefusal | { status: "limited" } | { status: "subscriptionNeeded" } | { status: "started" }
> {
  const actor = await getBrandActor({ organizationId: asked, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const { organizationId, userId } = actor;

  const stored = isUuid(documentId)
    ? await db.query.brandDocuments.findFirst({ where: { id: documentId, organizationId } })
    : null;

  if (stored && isWebsite(stored) && !(await hasWebsiteSearchLeft(organizationId))) {
    return { status: "limited" };
  }

  if (!stored || !isWebsite(stored)) {
    const editor = await getSourceEditor({ organizationId: asked });

    if (editor.status !== "ready") {
      return editor;
    }
  }

  const started = isUuid(documentId)
    ? await db.transaction(async (tx) => {
        if (!(await claimSetupUse(tx, { limit: "rereadsADay", organizationId }))) {
          return null;
        }

        const count =
          (
            await tx
              .update(tables.brandDocuments)
              .set({ state: "owed" })
              .where(
                matching.brandDocuments({
                  archivedAt: { isNull: true },
                  id: documentId,
                  organizationId,
                  origin: { ne: "upload" },
                  state: { in: ["failed", "ready"] },
                }),
              )
          ).rowCount ?? 0;

        if (count > 0) {
          await oweFollowUps({
            db: tx,
            followUps: [{ input: { documentId }, kind: "readBrandDocument" }],
            userId,
          });
        }

        return tx.$count(
          tables.brandDocuments,
          matching.brandDocuments({
            archivedAt: { isNull: true },
            id: documentId,
            organizationId,
            origin: { ne: "upload" },
          }),
        );
      })
    : 0;

  if (started === null) {
    return { status: "limited" };
  }

  revalidateCacheTags([brandTeamTag(organizationId)]);
  return started > 0 ? { status: "started" } : { status: "notFound" };
}

/** Uses a file without the pages that couldn't be read, which a person decides knowing which they are. */
export async function skipUnreadPages({
  documentId,
  organizationId: asked,
}: {
  documentId: string;
  organizationId?: string;
}): Promise<BrandRefusal | { status: "subscriptionNeeded" } | { status: "started" }> {
  const actor = await getSourceEditor({ organizationId: asked });

  if (actor.status !== "ready") {
    return actor;
  }

  const { organizationId, userId } = actor;

  const isStarted =
    isUuid(documentId) &&
    (await db.transaction(async (tx) => {
      const count =
        (
          await tx
            .update(tables.brandDocuments)
            .set({ state: "owed" })
            .where(
              matching.brandDocuments({
                RAW: (row, { sql }) => sql`cardinality(${row.unreadPages}) > 0`,
                archivedAt: { isNull: true },
                id: documentId,
                organizationId,
                state: "failed",
              }),
            )
        ).rowCount ?? 0;

      if (count > 0) {
        await oweFollowUps({
          db: tx,
          followUps: [{ input: { documentId, skipUnread: true }, kind: "readBrandDocument" }],
          userId,
        });
      }

      return count > 0;
    }));

  revalidateCacheTags([brandTeamTag(organizationId)]);
  return { status: isStarted ? "started" : "notFound" };
}
