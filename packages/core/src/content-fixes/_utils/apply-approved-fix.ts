import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, prisma } from "@zoonk/db";
import { type StoredChange, contentFixChangesSchema } from "../contract";
import { findStoredHandler } from "../handlers/registry";
import {
  type ContentFixMedia,
  type ProducedContentFixMedia,
  readContentFixMedia,
} from "../media-schema";
import { applyFixChanges, lockFixPlans, lockFixRows } from "./apply-content-fix";
import { changedSince } from "./changed-since";
import { type FixScope, ofScope, toWriter } from "./fix-scope";
import { readFixedQuestions, refreshMistakesAfterFix } from "./fixed-questions";
import { resolveContentFix, storedChange } from "./prepare-content-fix";
import { readyFixMedia } from "./ready-fix-media";
import { type FixUnit } from "./resolved-change";

const STALE_CONTENT =
  "The content changed after this fix was proposed. Propose it again from what's there now.";

/** The clips a reviewed change no longer needs, prepared again now; null when it changed. */
function droppedClips(stored: StoredChange, fresh: StoredChange | undefined): string[] | null {
  if (isDeepStrictEqual(fresh, stored)) {
    return [];
  }

  return fresh ? findStoredHandler(stored).linkedSince(stored, fresh) : null;
}

type Prepared =
  | {
      changes: StoredChange[];
      media: ContentFixMedia;
      produced: Map<string, ProducedContentFixMedia>;
    }
  | { staleReason: string };

/**
 * Prepares the fix again and returns what to apply: the reviewed changes and media, or a reason
 * it went stale. A change that now links a shared row created since applies as prepared now.
 */
async function prepareAgain(
  tx: TransactionClient,
  {
    askedAt,
    fixId,
    media,
    reverts,
    scope,
    stored,
    unitId,
  }: {
    askedAt: Date;
    fixId: string;
    media: ContentFixMedia;
    reverts: { decidedAt: Date | null } | null;
    scope: FixScope;
    stored: StoredChange[];
    unitId: string;
  },
): Promise<Prepared> {
  if (
    reverts?.decidedAt &&
    (await changedSince(tx, { askedAt, fixId, scope, since: reverts.decidedAt, stored, unitId }))
  ) {
    return { staleReason: STALE_CONTENT };
  }

  const fresh = await resolveContentFix(
    tx,
    stored.map((change) => storedChange(change, scope)),
    scope,
  );

  if (!fresh.ok) {
    return { staleReason: fresh.problem };
  }

  const dropped = stored.map((change, index) => droppedClips(change, fresh.fix.changes[index]));

  if (fresh.fix.changes.length !== stored.length || dropped.some((keys) => keys === null)) {
    return { staleReason: STALE_CONTENT };
  }

  const unneeded = new Set(dropped.flat());
  const kept = media.filter(({ need }) => !unneeded.has(need.key));
  const expectedMedia = new Map(fresh.fix.media.map((need) => [need.key, need]));
  const reviewedMedia = new Map(kept.map(({ need }) => [need.key, need]));

  if (!isDeepStrictEqual(expectedMedia, reviewedMedia)) {
    return { staleReason: STALE_CONTENT };
  }

  const produced = await readyFixMedia(tx, kept);

  return produced
    ? { changes: fresh.fix.changes, media: kept, produced }
    : { staleReason: "The reviewed media changed. Propose the fix again." };
}

type Applied =
  | { changes: StoredChange[]; status: "applied"; unit: FixUnit }
  | { status: "stale" }
  | null;

/**
 * Claims one approved fix and applies it in its own transaction: it applies only while every row
 * still holds the `before` the fix recorded and the rules still accept it, and otherwise ends
 * stale with nothing written. Null when another request claimed it first.
 */
export function applyApprovedFix({
  deciderId,
  fixId,
  scope,
}: {
  deciderId: string;
  fixId: string;
  scope: FixScope;
}): Promise<Applied> {
  return prisma.$transaction(async (tx): Promise<Applied> => {
    const { count } = await tx.contentFix.updateMany({
      data: { decidedAt: new Date(), status: "applied" },
      where: { ...ofScope(scope), deciderId, id: fixId, status: "approved" },
    });

    if (count === 0) {
      return null;
    }

    const fix = await tx.contentFix.findUniqueOrThrow({
      select: {
        changes: true,
        createdAt: true,
        media: true,
        reverts: { select: { decidedAt: true } },
        unit: true,
        unitId: true,
      },
      where: { id: fixId },
    });

    const changes = contentFixChangesSchema.parse(fix.changes);
    const media = readContentFixMedia(fix.media);
    const unit = { id: fix.unitId, kind: fix.unit };

    await lockFixPlans(tx, changes);
    await lockFixRows(tx, { changes, unit });

    const now = new Date();

    // Fixes that waited on these locks are ordered by when they applied, not when they were claimed.
    await tx.contentFix.update({ data: { decidedAt: now }, where: { id: fixId } });

    const prepared = await prepareAgain(tx, {
      askedAt: fix.createdAt,
      fixId,
      media,
      reverts: fix.reverts,
      scope,
      stored: changes,
      unitId: unit.id,
    });

    if ("staleReason" in prepared) {
      await tx.contentFix.update({
        data: { staleReason: prepared.staleReason, status: "stale" },
        where: { id: fixId },
      });

      return { status: "stale" };
    }

    if (prepared.media.length !== media.length) {
      await tx.contentFix.update({
        data: { changes: prepared.changes, media: prepared.media },
        where: { id: fixId },
      });
    }

    const fixedQuestions = await readFixedQuestions(tx, prepared.changes);

    await applyFixChanges(tx, {
      changes: prepared.changes,
      context: { deciderId, fixId, media: prepared.produced, now, writer: toWriter(scope) },
      unit,
    });

    await refreshMistakesAfterFix(tx, fixedQuestions);

    return { changes: prepared.changes, status: "applied", unit };
  });
}
