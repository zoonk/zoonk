import "server-only";
import { prisma, sql } from "@zoonk/db";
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

  return prisma.$transaction(async (tx) => {
    const [fix] = await tx.$queryRaw<{ media: unknown }[]>(sql`
      SELECT media FROM content_fixes WHERE id = ${fixId}::uuid AND status = 'proposed'
        AND organization_id IS NOT DISTINCT FROM ${organizationId}::uuid FOR UPDATE`);

    if (!fix) {
      return { status: "notFound" } as const;
    }

    const media = readContentFixMedia(fix.media);
    const failed = media.filter(({ result }) => result === "failed");

    if (failed.length === 0 || media.some(({ result }) => result === null)) {
      return { retried: 0, status: "retried" } as const;
    }

    await tx.contentFix.update({
      data: {
        media: media.map((entry) =>
          entry.result === "failed" ? { need: entry.need, result: null } : entry,
        ),
        mediaOwedAt: new Date(),
      },
      where: { id: fixId },
    });

    await oweFollowUps({
      db: tx,
      followUps: [{ input: { fixId }, kind: "prepareContentFixMedia" }],
      userId,
    });

    return { retried: failed.length, status: "retried" } as const;
  });
}
