import "server-only";
import { db } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning, reportFailure } from "@zoonk/utils/logger";
import {
  type AttachedCopies,
  copyAttached,
  deleteUnusedCopies,
} from "../../brands/attachments/_utils/attached-copies";
import { releaseAttachments } from "../../brands/attachments/_utils/hold-attachments";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import {
  collectCourseContentTags,
  notifyCourseContent,
  revalidateCourseContent,
} from "../../cache/revalidate-course-content";
import { brandTeamTag } from "../../cache/tags";
import { openSentTrainings } from "../../teams/required/open-written-laws";
import { contentFixChangesSchema } from "../contract";
import { applyApprovedFix, applyFixesTogether } from "./apply-approved-fix";
import { getFixCacheTags } from "./apply-content-fix";
import { logContentFix } from "./content-fix-view";
import { type Decided, readOutcomes } from "./decision";
import { cacheUnits } from "./fix-cache-units";
import { type FixScope, ofScope } from "./fix-scope";
import { type FixUnit } from "./resolved-change";
import { listAttached } from "./written-screens";

type ApprovedBatch = { batchId: string; deciderId: string; scope: FixScope };
type CopiedBatch = ApprovedBatch & { copies: AttachedCopies };

async function notifyApps(units: readonly FixUnit[]): Promise<boolean> {
  const { error } = await safeAsync(async () => {
    const tags = await Promise.all(units.map((unit) => getFixCacheTags(unit)));

    // Staff are told whether Main heard, so this notice is awaited instead of sent after the response.
    const notice = await collectCourseContentTags(async () => {
      revalidateCourseContent([...new Set(tags.flat())]);
    });

    if (notice.tags.length > 0) {
      await notifyCourseContent(notice.tags);
    }
  });

  if (error) {
    reportFailure("Applied content fixes couldn't refresh the apps' caches", { error });
  }

  return !error;
}

async function applyOne({
  batchId,
  copies,
  deciderId,
  fixId,
  scope,
}: CopiedBatch & { fixId: string }): Promise<FixUnit[]> {
  const started = performance.now();

  const { data, error } = await safeAsync(() =>
    applyApprovedFix({ copies, deciderId, fixId, scope }),
  );

  if (error) {
    logWarning("An approved content fix couldn't apply; resuming the batch tries it again", error);
  }

  const outcome = error ? "error" : (data?.status ?? "skipped");
  logContentFix({ action: "apply", actorUserId: deciderId, batchId, fixId, outcome, started });

  if (data?.status !== "applied") {
    return [];
  }

  return cacheUnits(data);
}

async function applyWhole({
  batchId,
  copies,
  deciderId,
  fixIds,
  scope,
}: CopiedBatch & { fixIds: readonly string[] }): Promise<FixUnit[]> {
  const started = performance.now();

  const { data, error } = await safeAsync(() =>
    applyFixesTogether({ copies, deciderId, fixIds, scope }),
  );

  if (error) {
    logWarning("An edit couldn't apply; finishing it tries it again", error);
  }

  const applied = Array.isArray(data) ? data : null;
  const refused = data && !applied ? "stale" : "skipped";
  const outcome = error ? "error" : ((applied && "applied") ?? refused);

  for (const fixId of fixIds) {
    logContentFix({ action: "apply", actorUserId: deciderId, batchId, fixId, outcome, started });
  }

  return (applied ?? []).flatMap((fix) => cacheUnits(fix));
}

async function applyInOrder({
  fixIds,
  ...batch
}: CopiedBatch & { fixIds: readonly string[] }): Promise<FixUnit[]> {
  const [fixId, ...rest] = fixIds;

  if (!fixId) {
    return [];
  }

  const unit = await applyOne({ ...batch, fixId });
  const later = await applyInOrder({ ...batch, fixIds: rest });

  return [...unit, ...later];
}

/** What it applied stays when this fails: the day's round opens the same courses. */
async function openOurCourses(deciderId: string): Promise<void> {
  const { error } = await safeAsync(() => openSentTrainings(deciderId));

  if (error) {
    reportFailure("A course whose lessons are all written couldn't open", { error });
  }
}

/**
 * Applies the batch's fixes this approver approved, in proposal order, so a later fix sees what an
 * earlier one wrote. Each is a proposal of its own with its own transaction, and one that fails
 * stays approved for a resume. `isWhole` is one person's single edit: all of it applies or none.
 */
export async function applyApprovedBatch({
  isWhole = false,
  ...batch
}: ApprovedBatch & { isWhole?: boolean }): Promise<Decided> {
  const { batchId, deciderId, scope } = batch;

  const approved = await db.query.contentFixes.findMany({
    columns: { changes: true, id: true },
    orderBy: { id: "asc" },
    where: { ...ofScope(scope), batchId, deciderId, status: "approved" },
  });

  const fixIds = approved.map((fix) => fix.id);

  const copies = await copyAttached(
    listAttached(approved.flatMap((fix) => contentFixChangesSchema.parse(fix.changes))),
  );

  const units =
    isWhole && fixIds.length > 0
      ? await applyWhole({ ...batch, copies, fixIds })
      : await applyInOrder({ ...batch, copies, fixIds });

  await Promise.all([deleteUnusedCopies(copies), releaseAttachments([batchId])]);

  if (scope.kind === "company") {
    revalidateCacheTags([brandTeamTag(scope.organizationId)]);
  } else if (units.some(({ kind }) => kind === "lesson")) {
    await openOurCourses(deciderId);
  }

  return {
    cacheNotified: units.length > 0 ? await notifyApps(units) : null,
    fixes: await readOutcomes({ batchId }, scope),
    status: "decided",
  };
}
