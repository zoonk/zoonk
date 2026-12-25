import "server-only";
import { db, eq, foundRow, sql, tables } from "@zoonk/db";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { readContentFixMedia } from "../media-schema";
import { type FixScope, scopeOrganizationId } from "./fix-scope";

export type Retried = {
  /** How many media this request asked for again; a repeat, or media still being made, finds none. */
  retried: number;
  status: "retried";
};

/**
 * Sets the failed media back to waiting and owes their making again, in the transaction that
 * locks the fix. Media still being made holds the retry, so the run making it never misses one.
 */
export async function retryFailedMedia({
  fixId,
  scope,
  userId,
}: {
  fixId: string;
  scope: FixScope;
  userId: string;
}): Promise<{ status: "notFound" } | Retried> {
  const organizationId = scopeOrganizationId(scope);

  return db.transaction(async (tx) => {
    const [fix] = (
      await tx.execute<{ media: unknown }>(sql`
      SELECT media FROM content_fixes WHERE id = ${fixId}::uuid AND status = 'proposed'
        AND organization_id IS NOT DISTINCT FROM ${organizationId}::uuid FOR UPDATE`)
    ).rows;

    if (!fix) {
      return { status: "notFound" } as const;
    }

    const media = readContentFixMedia(fix.media);
    const failed = media.filter(({ result }) => result === "failed");

    if (failed.length === 0 || media.some(({ result }) => result === null)) {
      return { retried: 0, status: "retried" } as const;
    }

    foundRow(
      await tx
        .update(tables.contentFixes)
        .set({
          media: media.map((entry) =>
            entry.result === "failed" ? { need: entry.need, result: null } : entry,
          ),
          mediaOwedAt: new Date(),
        })
        .where(eq(tables.contentFixes.id, fixId))
        .returning({ id: tables.contentFixes.id }),
    );

    await oweFollowUps({
      db: tx,
      followUps: [{ input: { fixId }, kind: "prepareContentFixMedia" }],
      userId,
    });

    return { retried: failed.length, status: "retried" } as const;
  });
}
