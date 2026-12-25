import "server-only";
import { generateMindMapStructure } from "@zoonk/ai/tasks/mind-maps/mind-map-structure";
import { db, matching, tables } from "@zoonk/db";
import { getPrivateReaderId, toPrivateTo } from "../library/private-to";
import { loadMindMapSource } from "./_utils/load-mind-map-source";
import {
  type DrawingRows,
  type DrawnMindMap,
  type MindMapAnalytics,
  type MindMapCandidate,
  type MindMapImageCheck,
  checkMapImage,
  claimRedraw,
  drawMap,
  holdDrawing,
  removeMapImage,
  saveCandidate,
  showCandidate,
  showMap,
  toDrawingContext,
} from "./_utils/map-drawing";

export type {
  DrawnMindMap,
  MindMapAnalytics,
  MindMapCandidate,
  MindMapImageCheck,
} from "./_utils/map-drawing";

async function findMindMap(chapterId: string) {
  return db.query.chapterMindMaps
    .findFirst({
      where: { chapterId },
      with: { chapter: { columns: { organizationId: true, ownerId: true, visibility: true } } },
    })
    .then((row) => row ?? null);
}

/** Workflow bridge, not authorization: records the owner before it starts any lessons. */
export async function holdChapterMindMap({
  chapterId,
  runId,
}: {
  chapterId: string;
  runId: string;
}): Promise<boolean> {
  const rows = chapterRows(chapterId);
  return holdDrawing({ id: chapterId, kind: "chapter", map: await rows.find(), rows, runId });
}

/** Workflow bridge, not authorization: claims an owed redraw for runId unless another live run owns the map, and gives it up after its last attempt. */
export function claimChapterMindMapRedraw({
  chapterId,
  isRunActive,
  runId,
}: {
  chapterId: string;
  isRunActive: (runId: string) => Promise<boolean>;
  runId: string;
}): Promise<boolean> {
  return claimRedraw({ isRunActive, rows: chapterRows(chapterId), runId });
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

  if (map.runId !== analytics.runId || map.status !== "running") {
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
    analytics: toDrawingContext({ analytics, libraryOnly: map.chapter.visibility === "public" }),
    chapter: source,
  });

  const saved = await db
    .update(tables.chapterMindMaps)
    .set({
      language: source.language,
      model: provenance.model,
      promptVersion: provenance.promptVersion,
      structure: data,
    })
    .where(matching.chapterMindMaps({ chapterId, runId: analytics.runId, status: "running" }));

  return (saved.rowCount ?? 0) === 1;
}

function chapterRows(chapterId: string): DrawingRows {
  return {
    find: async () => {
      const map = await findMindMap(chapterId);

      if (!map) {
        return null;
      }

      const ownerId = getPrivateReaderId(toPrivateTo(map.chapter));

      return {
        ...map,
        keepRunning: map.redrawOwedAt !== null,
        libraryOnly: ownerId === null,
        ownerId,
        shownAfterCheck: false,
      };
    },
    label: `Chapter ${chapterId}`,
    update: async ({ data, where }) => {
      const updated = await db
        .update(tables.chapterMindMaps)
        .set(data)
        .where(matching.chapterMindMaps({ ...where, chapterId }));

      return updated.rowCount ?? 0;
    },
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

/** Workflow bridge, not authorization; checks the shown picture, or a redraw before it's shown, and treats maps without a picture as passed. */
export function checkChapterMindMapImage({
  analytics,
  candidate,
  chapterId,
}: {
  analytics: MindMapAnalytics;
  candidate?: MindMapCandidate;
  chapterId: string;
}): Promise<MindMapImageCheck> {
  return checkMapImage({ analytics, candidate, rows: chapterRows(chapterId) });
}

/** Workflow bridge, not authorization; stores a redraw apart from the map, which keeps its picture. */
export function saveChapterMindMapCandidate({
  chapterId,
  drawn,
  runId,
}: {
  chapterId: string;
  drawn: DrawnMindMap | null;
  runId: string;
}): Promise<MindMapCandidate | null> {
  return saveCandidate({ drawn, rows: chapterRows(chapterId), runId });
}

/** Workflow bridge, not authorization; puts a checked redraw in the map's picture's place. */
export function showChapterMindMapCandidate({
  candidate,
  chapterId,
  runId,
}: {
  candidate: MindMapCandidate;
  chapterId: string;
  runId: string;
}): Promise<void> {
  return showCandidate({ candidate, rows: chapterRows(chapterId), runId });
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
  await db
    .update(tables.chapterMindMaps)
    .set({ redrawOwedAt: null, status: "completed" })
    .where(matching.chapterMindMaps({ chapterId, redrawOwedAt: { isNotNull: true }, runId }));

  await db
    .update(tables.chapterMindMaps)
    .set({ status: "failed" })
    .where(matching.chapterMindMaps({ chapterId, runId, status: "running" }));
}

export async function finishChapterMindMapRedraw({
  chapterId,
  runId,
}: {
  chapterId: string;
  runId: string;
}): Promise<void> {
  await db
    .update(tables.chapterMindMaps)
    .set({ redrawOwedAt: null, status: "completed" })
    .where(matching.chapterMindMaps({ chapterId, runId }));
}

/** Includes maps a live run still redraws, which a start under the map's run token joins. */
export async function listOwedMindMapRedraws(): Promise<string[]> {
  const rows = await db.query.chapterMindMaps.findMany({
    limit: 100,
    orderBy: { redrawOwedAt: "asc" },
    where: { redrawOwedAt: { isNotNull: true } },
  });

  return rows.map((row) => row.chapterId);
}
