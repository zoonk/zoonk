import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type Filter, type TransactionClient, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { type AttachedCopies } from "../../brands/attachments/_utils/attached-copies";
import { clearPublishedDraft } from "../../brands/lesson-drafts/_utils/draft-request-key";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { noteCourseChange } from "../../teams/trainings/note-course-change";
import { type StoredChange, contentFixChangesSchema } from "../contract";
import { findStoredHandler } from "../handlers/registry";
import {
  type ContentFixMedia,
  type ProducedContentFixMedia,
  readContentFixMedia,
} from "../media-schema";
import { applyFixChanges, lockFixPlans, lockFixRows } from "./apply-content-fix";
import { changedSince } from "./changed-since";
import { cacheUnits } from "./fix-cache-units";
import { type FixScope, ofScope, toWriter } from "./fix-scope";
import { readFixedQuestions, refreshMistakesAfterFix } from "./fixed-questions";
import { resolveContentFix, storedChange } from "./prepare-content-fix";
import { readyFixMedia } from "./ready-fix-media";
import { type FixUnit } from "./resolved-change";
import { listAttached } from "./written-screens";

const STALE_CONTENT =
  "The content changed after this fix was proposed. Propose it again from what's there now.";

/** The plans a change reaches through are the same whatever order the database lists their rows in. */
function withSortedRoots(change: StoredChange): StoredChange {
  return "roots" in change && change.roots
    ? {
        ...change,
        roots: Object.fromEntries(
          Object.entries(change.roots).map(([kind, ids]) => [kind, ids?.toSorted()]),
        ),
      }
    : change;
}

/** The clips a reviewed change no longer needs, prepared again now; null when it changed. */
function droppedClips(stored: StoredChange, fresh: StoredChange | undefined): string[] | null {
  if (fresh && isDeepStrictEqual(withSortedRoots(fresh), withSortedRoots(stored))) {
    return [];
  }

  return fresh ? findStoredHandler(stored).linkedSince(stored, fresh) : null;
}

function hasCopies(changes: readonly StoredChange[], copies: AttachedCopies): boolean {
  return listAttached(changes).every(({ id }) => copies.has(id));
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
    copies,
    fixId,
    media,
    reverts,
    scope,
    stored,
    unitId,
  }: {
    askedAt: Date;
    copies: AttachedCopies;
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

  if (!hasCopies(stored, copies)) {
    return { staleReason: "A picture isn't the one that was reviewed. Attach it again." };
  }

  const dropped = stored.map((change, index) => droppedClips(change, fresh.fix.changes[index]));

  if (fresh.fix.changes.length !== stored.length || dropped.includes(null)) {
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

type Applied = { changes: StoredChange[]; status: "applied"; unit: FixUnit };

type Approved = {
  askedAt: Date;
  changes: StoredChange[];
  id: string;
  media: ContentFixMedia;
  reverts: { decidedAt: Date | null } | null;
  unit: FixUnit;
};

/** Claims approved fixes, all of them or none, and locks every row they write. */
async function claimFixes(
  tx: TransactionClient,
  { deciderId, fixIds, scope }: { deciderId: string; fixIds: readonly string[]; scope: FixScope },
): Promise<Approved[] | null> {
  const where = { id: { in: [...fixIds] } } satisfies Filter<"contentFixes">;

  const count =
    (
      await tx
        .update(tables.contentFixes)
        .set({ decidedAt: new Date(), status: "applied" })
        .where(
          matching.contentFixes({ ...where, ...ofScope(scope), deciderId, status: "approved" }),
        )
    ).rowCount ?? 0;

  if (count === 0) {
    return null;
  }

  if (count !== fixIds.length) {
    throw new Error("Another request holds a part of these fixes.");
  }

  const rows = await tx.query.contentFixes.findMany({
    columns: { changes: true, createdAt: true, id: true, media: true, unit: true, unitId: true },
    orderBy: { id: "asc" },
    where,
    with: { reverts: { columns: { decidedAt: true } } },
  });

  const fixes = rows.map(({ changes, createdAt, id, media, reverts, unit, unitId }) => ({
    askedAt: createdAt,
    changes: contentFixChangesSchema.parse(changes),
    id,
    media: readContentFixMedia(media),
    reverts,
    unit: { id: unitId, kind: unit },
  }));

  for (const { changes } of fixes) {
    // oxlint-disable-next-line no-await-in-loop -- An interactive transaction runs one statement at a time.
    await lockFixPlans(tx, changes);
  }

  await lockFixRows(tx, fixes);
  return fixes;
}

type Decision = { copies: AttachedCopies; deciderId: string; scope: FixScope };

/** Writes one claimed fix, or says why what it changes is no longer as it was reviewed. */
async function writeFix(
  tx: TransactionClient,
  {
    copies,
    deciderId,
    fix: { askedAt, changes, id: fixId, media, reverts, unit },
    scope,
  }: Decision & { fix: Approved },
): Promise<Applied | { staleReason: string }> {
  const now = new Date();

  // Fixes that waited on these locks are ordered by when they applied, not when they were claimed.
  foundRow(
    await tx
      .update(tables.contentFixes)
      .set({ decidedAt: now })
      .where(eq(tables.contentFixes.id, fixId))
      .returning({ id: tables.contentFixes.id }),
  );

  const prepared = await prepareAgain(tx, {
    askedAt,
    copies,
    fixId,
    media,
    reverts,
    scope,
    stored: changes,
    unitId: unit.id,
  });

  if ("staleReason" in prepared) {
    return prepared;
  }

  if (prepared.media.length !== media.length) {
    foundRow(
      await tx
        .update(tables.contentFixes)
        .set({ changes: prepared.changes, media: prepared.media })
        .where(eq(tables.contentFixes.id, fixId))
        .returning({ id: tables.contentFixes.id }),
    );
  }

  const fixedQuestions = await readFixedQuestions(tx, prepared.changes);

  await applyFixChanges(tx, {
    changes: prepared.changes,
    context: { copies, deciderId, fixId, media: prepared.produced, now, writer: toWriter(scope) },
    unit,
  });

  const newKeys = await refreshMistakesAfterFix(tx, fixedQuestions);

  await oweFollowUps({
    db: tx,
    followUps: newKeys.map((itemId) => ({ input: { itemId }, kind: "correctGivenQuestions" })),
    userId: deciderId,
  });

  if (scope.kind === "company" && scope.product === "teams") {
    await noteCourseChange(tx, {
      byHand: scope.byHand === true,
      changes: prepared.changes,
      deciderId,
      now,
      organizationId: scope.organizationId,
      units: cacheUnits({ changes: prepared.changes, unit }),
    });
  }

  return { changes: prepared.changes, status: "applied", unit };
}

/**
 * Claims one approved fix and applies it in its own transaction: it applies only while every row
 * still holds the `before` the fix recorded and the rules still accept it, and otherwise ends
 * stale with nothing written. Null when another request claimed it first.
 */
export function applyApprovedFix({
  fixId,
  ...decision
}: Decision & { fixId: string }): Promise<Applied | { status: "stale" } | null> {
  return db.transaction(async (tx) => {
    const [fix] = (await claimFixes(tx, { ...decision, fixIds: [fixId] })) ?? [];

    if (!fix) {
      return null;
    }

    const written = await writeFix(tx, { ...decision, fix });

    if ("staleReason" in written) {
      foundRow(
        await tx
          .update(tables.contentFixes)
          .set({ staleReason: written.staleReason, status: "stale" })
          .where(eq(tables.contentFixes.id, fixId))
          .returning({ id: tables.contentFixes.id }),
      );

      return { status: "stale" };
    }

    return written;
  });
}

/** One of the fixes went stale, which takes back what the others wrote. */
class StaleTogetherError extends Error {
  override readonly name = "StaleTogetherError";
}

/** A long lesson rewritten whole, with everything practice asks about it. */
const TOGETHER_TIMEOUT_MS = 60_000;

/**
 * Applies one person's own edit whole: every fix, in order, or none. Once one is stale they all are.
 * Null when another request claimed them first.
 */
export async function applyFixesTogether({
  fixIds,
  ...decision
}: Decision & { fixIds: readonly string[] }): Promise<Applied[] | { status: "stale" } | null> {
  try {
    return await db.transaction(
      async (tx) => {
        const fixes = await claimFixes(tx, { ...decision, fixIds });
        const applied: Applied[] = [];

        for (const fix of fixes ?? []) {
          // oxlint-disable-next-line no-await-in-loop -- Each fix sees what the one before it wrote.
          const written = await writeFix(tx, { ...decision, fix });

          if ("staleReason" in written) {
            throw new StaleTogetherError(written.staleReason);
          }

          applied.push(written);
        }

        if ((await clearPublishedDraft(tx, fixIds)) === "newer") {
          throw new StaleTogetherError("Someone changed the draft while it was being published.");
        }

        return fixes && applied;
      },
      { timeoutMs: TOGETHER_TIMEOUT_MS },
    );
  } catch (error) {
    if (!(error instanceof StaleTogetherError)) {
      throw error;
    }

    await db
      .update(tables.contentFixes)
      .set({ decidedAt: new Date(), staleReason: error.message, status: "stale" })
      .where(matching.contentFixes({ id: { in: [...fixIds] }, status: "approved" }));

    return { status: "stale" };
  }
}
