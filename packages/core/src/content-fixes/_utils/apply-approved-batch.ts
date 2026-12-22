import "server-only";
import { prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning, reportFailure } from "@zoonk/utils/logger";
import {
  collectCourseContentTags,
  notifyCourseContent,
  revalidateCourseContent,
} from "../../cache/revalidate-course-content";
import { applyApprovedFix } from "./apply-approved-fix";
import { getFixCacheTags } from "./apply-content-fix";
import { logContentFix } from "./content-fix-view";
import { type Decided, readOutcomes } from "./decision";
import { cacheUnits } from "./fix-cache-units";
import { type FixScope, ofScope } from "./fix-scope";
import { type FixUnit } from "./resolved-change";

type ApprovedBatch = { batchId: string; deciderId: string; scope: FixScope };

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
  deciderId,
  fixId,
  scope,
}: ApprovedBatch & { fixId: string }): Promise<FixUnit[]> {
  const started = performance.now();
  const { data, error } = await safeAsync(() => applyApprovedFix({ deciderId, fixId, scope }));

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

async function applyInOrder({
  fixIds,
  ...batch
}: ApprovedBatch & { fixIds: readonly string[] }): Promise<FixUnit[]> {
  const [fixId, ...rest] = fixIds;

  if (!fixId) {
    return [];
  }

  const unit = await applyOne({ ...batch, fixId });
  const later = await applyInOrder({ ...batch, fixIds: rest });

  return [...unit, ...later];
}

/**
 * Applies the batch's fixes this approver approved, one transaction each and in proposal order,
 * so a later fix sees what an earlier one wrote. One that fails stays approved for a resume.
 */
export async function applyApprovedBatch(batch: ApprovedBatch): Promise<Decided> {
  const { batchId, deciderId, scope } = batch;

  const approved = await prisma.contentFix.findMany({
    orderBy: { id: "asc" },
    select: { id: true },
    where: { ...ofScope(scope), batchId, deciderId, status: "approved" },
  });

  const units = await applyInOrder({ ...batch, fixIds: approved.map((fix) => fix.id) });

  return {
    cacheNotified: units.length > 0 ? await notifyApps(units) : null,
    fixes: await readOutcomes({ batchId }, scope),
    status: "decided",
  };
}
