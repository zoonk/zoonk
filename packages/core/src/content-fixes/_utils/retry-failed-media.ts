import "server-only";
import { found, prisma, queryRows, sql } from "@zoonk/db";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { readContentFixMedia } from "../media-schema";
import { type FixScope, ofScope } from "./fix-scope";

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
  const { organizationId } = ofScope(scope);

  return prisma.transaction(async (tx) => {
    const [fix] = await queryRows(
      sql`
      SELECT media FROM content_fixes WHERE id = ${fixId}::uuid AND status = 'proposed'
        AND organization_id IS NOT DISTINCT FROM ${organizationId}::uuid FOR UPDATE`,
      { media: "pg/jsonb@1" },
      tx,
    );

    if (!fix) {
      return { status: "notFound" } as const;
    }

    const media = readContentFixMedia(fix.media);
    const failed = media.filter(({ result }) => result === "failed");

    if (failed.length === 0 || media.some(({ result }) => result === null)) {
      return { retried: 0, status: "retried" } as const;
    }

    await found(
      tx.orm.public.ContentFix.where({ id: fixId }).updateAll({
        media: media.map((entry) =>
          entry.result === "failed" ? { need: entry.need, result: null } : entry,
        ),
        mediaOwedAt: new Date(),
      }),
    );

    await oweFollowUps({
      db: tx,
      followUps: [{ input: { fixId }, kind: "prepareContentFixMedia" }],
      userId,
    });

    return { retried: failed.length, status: "retried" } as const;
  });
}
