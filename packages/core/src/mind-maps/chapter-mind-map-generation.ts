import "server-only";
import { generateMindMapStructure } from "@zoonk/ai/tasks/mind-maps/mind-map-structure";
import { prisma } from "@zoonk/db";
import { loadMindMapSource } from "./_utils/load-mind-map-source";
import {
  type DrawingRows,
  type DrawnMindMap,
  type MindMapAnalytics,
  type MindMapImageCheck,
  checkMapImage,
  drawMap,
  removeMapImage,
  showMap,
  toDrawingContext,
} from "./_utils/map-drawing";

export type { DrawnMindMap, MindMapAnalytics, MindMapImageCheck } from "./_utils/map-drawing";

async function findMindMap(chapterId: string) {
  return prisma.chapterMindMap.findUnique({
    include: { chapter: { select: { ownerId: true, visibility: true } } },
    where: { chapterId },
  });
}

/** Workflow bridge, not authorization: keeps a claimed map on its way while its lessons are written. */
export async function holdChapterMindMap({
  chapterId,
  runId,
}: {
  chapterId: string;
  runId: string;
}): Promise<void> {
  await prisma.chapterMindMap.updateMany({
    data: { runId, updatedAt: new Date() },
    where: { OR: [{ runId }, { runId: null }], chapterId, status: "running" },
  });
}

/** A run that fails gives its redraw up itself; this ends the redraws whose runs keep dying before they can. */
const MAX_REDRAW_ATTEMPTS = 3;

/** Workflow bridge, not authorization: claims an owed redraw for runId unless another live run owns the map, and gives it up after its last attempt. */
export async function claimChapterMindMapRedraw({
  chapterId,
  isRunActive,
  runId,
}: {
  chapterId: string;
  isRunActive: (runId: string) => Promise<boolean>;
  runId: string;
}): Promise<boolean> {
  const map = await prisma.chapterMindMap.findUnique({
    select: { redrawOwedAt: true, runId: true, status: true },
    where: { chapterId },
  });

  if (!map?.redrawOwedAt) {
    return false;
  }

  const running = map.status === "running";

  if (running && map.runId === runId) {
    return true;
  }

  if (running && map.runId && (await isRunActive(map.runId))) {
    return false;
  }

  const unowned = {
    chapterId,
    redrawOwedAt: { not: null },
    ...(running
      ? { runId: map.runId, status: "running" as const }
      : { status: "completed" as const }),
  };

  const claimed = await prisma.chapterMindMap.updateMany({
    data: { redrawAttempts: { increment: 1 }, runId, status: "running" },
    where: { ...unowned, redrawAttempts: { lt: MAX_REDRAW_ATTEMPTS } },
  });

  if (claimed.count > 0) {
    return true;
  }

  await prisma.chapterMindMap.updateMany({
    data: { redrawOwedAt: null, status: "completed" },
    where: { ...unowned, redrawAttempts: { gte: MAX_REDRAW_ATTEMPTS } },
  });

  return false;
}

/** Workflow bridge, not authorization; requires a learner-claimed run and preserves existing text on retries. */
export async function writeChapterMindMapStructure({
  analytics,
  chapterId,
}: {
  analytics: MindMapAnalytics;
  chapterId: string;
}): Promise<boolean> {
  const map = await findMindMap(chapterId);

  if (!map) {
    throw new Error(`Chapter ${chapterId} has no mind map to write.`);
  }

  const claimed = await prisma.chapterMindMap.updateMany({
    data: { runId: analytics.runId },
    where: { OR: [{ runId: null }, { runId: analytics.runId }], chapterId, status: "running" },
  });

  if (claimed.count === 0) {
    return false;
  }

  if (map.structure) {
    return true;
  }

  const source = await loadMindMapSource(chapterId);

  if (!source) {
    throw new Error(`Chapter ${chapterId} has no written lessons to make a mind map from.`);
  }

  const { data, provenance } = await generateMindMapStructure({
    analytics: toDrawingContext({ analytics, libraryOnly: !map.chapter.ownerId }),
    chapter: source,
  });

  await prisma.chapterMindMap.update({
    data: {
      language: source.language,
      model: provenance.model,
      promptVersion: provenance.promptVersion,
      structure: data,
    },
    where: { chapterId },
  });

  return true;
}

function chapterRows(chapterId: string): DrawingRows {
  return {
    find: async () => {
      const map = await findMindMap(chapterId);

      if (!map) {
        return null;
      }

      const ownerId = map.chapter.visibility === "private" ? map.chapter.ownerId : null;

      return {
        ...map,
        keepRunning: map.redrawOwedAt !== null,
        libraryOnly: ownerId === null,
        ownerId,
        shownAfterCheck: false,
      };
    },
    label: `Chapter ${chapterId}`,
    update: ({ data, where }) =>
      prisma.chapterMindMap.updateMany({ data, where: { ...where, chapterId } }),
  };
}

/** Workflow bridge, not authorization; without corrections returns null for an already-stored picture. Store in a separate durable step to avoid paying twice. */
export function drawChapterMindMap({
  analytics,
  chapterId,
  corrections,
}: {
  analytics: MindMapAnalytics;
  chapterId: string;
  corrections?: readonly string[];
}): Promise<DrawnMindMap | null> {
  return drawMap({ analytics, corrections, rows: chapterRows(chapterId) });
}

/** Workflow bridge, not authorization; show immediately, then check text afterward. Null drawn only finishes an already-stored map. Writes nothing once runId lost the map. */
export function showChapterMindMap({
  chapterId,
  drawn,
  runId,
}: {
  chapterId: string;
  drawn: DrawnMindMap | null;
  runId: string;
}): Promise<void> {
  return showMap({ drawn, rows: chapterRows(chapterId), runId });
}

/** Workflow bridge, not authorization; runs after display and treats maps without a picture as passed. */
export function checkChapterMindMapImage({
  analytics,
  chapterId,
}: {
  analytics: MindMapAnalytics;
  chapterId: string;
}): Promise<MindMapImageCheck> {
  return checkMapImage({ analytics, rows: chapterRows(chapterId) });
}

/** Workflow bridge, not authorization; removes only the named current image link of a map runId still owns and preserves the file for open readers. */
export function removeChapterMindMapImage({
  chapterId,
  imageUrl,
  runId,
}: {
  chapterId: string;
  imageUrl: string;
  runId: string;
}): Promise<void> {
  return removeMapImage({ imageUrl, rows: chapterRows(chapterId), runId });
}

/** Workflow bridge, not authorization; runId must still own the map. */
export async function failChapterMindMap({
  chapterId,
  runId,
}: {
  chapterId: string;
  runId: string;
}): Promise<void> {
  await prisma.chapterMindMap.updateMany({
    data: { redrawOwedAt: null, status: "completed" },
    where: { chapterId, redrawOwedAt: { not: null }, runId },
  });

  await prisma.chapterMindMap.updateMany({
    data: { status: "failed" },
    where: { OR: [{ runId }, { runId: null }], chapterId, status: "running" },
  });
}

export async function finishChapterMindMapRedraw({
  chapterId,
  runId,
}: {
  chapterId: string;
  runId: string;
}): Promise<void> {
  await prisma.chapterMindMap.updateMany({
    data: { redrawOwedAt: null, status: "completed" },
    where: { chapterId, runId },
  });
}

/** Includes maps a live run still redraws, which a start under the map's run token joins. */
export async function listOwedMindMapRedraws(): Promise<string[]> {
  const rows = await prisma.chapterMindMap.findMany({
    orderBy: { redrawOwedAt: "asc" },
    take: 100,
    where: { redrawOwedAt: { not: null } },
  });

  return rows.map((row) => row.chapterId);
}
