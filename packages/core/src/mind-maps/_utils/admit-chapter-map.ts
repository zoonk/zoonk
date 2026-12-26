import "server-only";
import { type TransactionClient, eq, foundRow, sql, tables } from "@zoonk/db";
import { findHold } from "../../brands/billing/holds";
import { lockLessonWriters } from "../../entitlements/_utils/lesson-writers";
import { type UsageLedger } from "../../entitlements/_utils/usage-ledger";
import { claimBundleInWrite } from "../../entitlements/bundle-claims";
import { type RefusedUsage, isRefusedUsage } from "../../entitlements/contract";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { getLessonGenerationStates } from "../../library/generation/lesson-generation-state";
import { type MindMapLaunch } from "../request-chapter-mind-map";
import { chapterMapClaims } from "./bulk-chapters";
import { type MindMapRow, getMindMapStatus } from "./mind-map-view";

/** A map its write admitted, with what a company that pays for it set aside. */
export type AdmittedMap = { chapterId: string; holdId?: string };

export type ChapterMapAdmission =
  | { decision: RefusedUsage; status: "refused" }
  | { map: AdmittedMap; status: "claimed" }
  | { status: "joined"; runId: string | null }
  | { status: "ready" };

/**
 * Waits for any request deciding on these maps, in chapter id order so writes that lock several
 * never wait on each other in a circle, then reads each map as it is now. A row it adds to lock a
 * chapter the write then refuses stays `pending`, which reads as no map.
 */
export async function lockMindMapRows(
  transaction: TransactionClient,
  { chapterIds, now }: { chapterIds: readonly string[]; now: Date },
): Promise<Map<string, MindMapRow>> {
  const ids = [...chapterIds].toSorted();

  await transaction.execute(sql`
    INSERT INTO chapter_mind_maps (chapter_id, language, status, created_at, updated_at)
    SELECT c.id, c.language, 'pending', ${now}::timestamp, ${now}::timestamp
    FROM library_chapters c
    WHERE c.id = ANY(${sql.param(ids)}::uuid[])
    ORDER BY c.id
    ON CONFLICT (chapter_id) DO NOTHING`);

  await transaction.execute(sql`
    SELECT id FROM chapter_mind_maps
    WHERE chapter_id = ANY(${sql.param(ids)}::uuid[])
    ORDER BY chapter_id
    FOR UPDATE`);

  const rows = await transaction.query.chapterMindMaps.findMany({
    columns: {
      chapterId: true,
      imageHeight: true,
      imageUrl: true,
      imageWidth: true,
      redrawOwedAt: true,
      runId: true,
      status: true,
      structure: true,
      thumbnailUrl: true,
      updatedAt: true,
    },
    where: { chapterId: { in: [...ids] } },
  });

  return new Map(rows.map(({ chapterId, ...row }) => [chapterId, row]));
}

/**
 * A chapter has one hold whoever asks for its map, so it pays only for a learner whose own claim the
 * same company took, on a first ask or a retry, and who asks from a goal it still pays for.
 */
async function findMapHold(
  transaction: TransactionClient,
  { chapterId, ledger }: { chapterId: string; ledger: UsageLedger },
): Promise<string | undefined> {
  const organizationId = ledger.sponsored?.sponsor.organizationId;

  if (!organizationId) {
    return undefined;
  }

  const [claim, hold] = await Promise.all([
    transaction.query.usageRecords.findFirst({
      columns: { sponsorOrganizationId: true },
      where: { kind: "mindMap", targetId: chapterId, userId: ledger.viewer.userId },
    }),
    findHold({ db: transaction, id: chapterId, work: "map" }),
  ]);

  return claim?.sponsorOrganizationId === organizationId && hold?.organizationId === organizationId
    ? hold.id
    : undefined;
}

/**
 * Decides one chapter's map from its locked row, for a tap and for "Create all" alike: a map that's
 * ready or being made by then is returned or joined and claims nothing. Otherwise the map and each
 * lesson it writes first are claimed together, or not at all, and the row is marked running.
 */
export async function admitChapterMap(
  transaction: TransactionClient,
  {
    chapterId,
    ledger,
    lessonIds,
    row,
  }: { chapterId: string; ledger: UsageLedger; lessonIds: readonly string[]; row: MindMapRow },
): Promise<{ admission: ChapterMapAdmission; ledger: UsageLedger }> {
  const current = getMindMapStatus({
    canHaveMap: true,
    claimed: false,
    lessonsToWrite: lessonIds.length,
    owed: false,
    row,
  });

  if (current === "ready") {
    return { admission: { status: "ready" }, ledger };
  }

  if (current === "drawing" || current === "writingLessons") {
    return { admission: { runId: row.runId, status: "joined" }, ledger };
  }

  const joined = await lockLessonWriters(transaction, lessonIds, ledger.viewer.userId);
  const states = await getLessonGenerationStates(lessonIds, transaction);

  const needed = lessonIds.filter((id) => {
    const state = states.get(id);
    return state && state.status !== "ready" && !(state.status === "failed" && state.setAside);
  });

  const claim = await claimBundleInWrite({
    claims: chapterMapClaims({ chapterId, lessonIds: needed }).map((item) =>
      item.kind === "lessonStart" && joined.has(item.targetId)
        ? { ...item, generated: false }
        : item,
    ),
    ledger,
    transaction,
  });

  if (isRefusedUsage(claim.decision)) {
    return { admission: { decision: claim.decision, status: "refused" }, ledger: claim.ledger };
  }

  foundRow(
    await transaction
      .update(tables.chapterMindMaps)
      .set({ runId: null, status: "running", updatedAt: ledger.now })
      .where(eq(tables.chapterMindMaps.chapterId, chapterId))
      .returning({ id: tables.chapterMindMaps.id }),
  );

  const holdId = await findMapHold(transaction, { chapterId, ledger });

  return { admission: { map: { chapterId, holdId }, status: "claimed" }, ledger: claim.ledger };
}

/** In the admitting write, so a map is owed only if its claim commits, and its run starts from it. */
export function oweMindMapLaunches(
  transaction: TransactionClient,
  { launch, maps, userId }: { launch: MindMapLaunch; maps: readonly AdmittedMap[]; userId: string },
) {
  const { analytics } = launch;

  return oweFollowUps({
    db: transaction,
    followUps: maps.map(({ chapterId, holdId }) => ({
      input: {
        chapterId,
        goalId: analytics.goalId,
        launch: { ...launch, analytics: { ...analytics, holdId } },
      },
      kind: "makeChapterMindMap" as const,
    })),
    userId,
  });
}
