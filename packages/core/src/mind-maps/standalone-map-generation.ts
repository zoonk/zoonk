import "server-only";
import { mindMapStructureSchema } from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { generateMindMapStructure } from "@zoonk/ai/tasks/mind-maps/mind-map-structure";
import { db, matching, tables } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { loadOwnMaterialText } from "../library/sources/own-material-text";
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
import { updateMindMapListing } from "./_utils/map-listing";

export type { MindMapAnalytics, MindMapCandidate, MindMapImageCheck } from "./_utils/map-drawing";

type MapRow = NonNullable<Awaited<ReturnType<typeof findMap>>>;

function findMap(mindMapId: string) {
  return db.query.mindMaps.findFirst({ where: { id: mindMapId } }).then((row) => row ?? null);
}

/** A standalone map's run finishes the map itself, after its picture's check. */
function mapRows(mindMapId: string): DrawingRows {
  return {
    find: async () => {
      const map = await findMap(mindMapId);
      return map && { ...map, keepRunning: true, libraryOnly: false, shownAfterCheck: true };
    },
    label: `Mind map ${mindMapId}`,
    update: async ({ data, where }) => {
      const updated = await db
        .update(tables.mindMaps)
        .set(data)
        .where(matching.mindMaps({ ...where, id: mindMapId }));

      return updated.rowCount ?? 0;
    },
  };
}

async function findMaker(mindMapId: string) {
  return db.query.learnerMindMaps
    .findFirst({
      columns: { sourceIds: true, words: true },
      orderBy: { createdAt: "asc" },
      where: { mindMapId, origin: "made" },
    })
    .then((row) => row ?? null);
}

async function buildStructureSource(map: MapRow) {
  if (map.visibility === "public") {
    return { topic: { language: map.language, scope: map.scope, title: map.title } };
  }

  const maker = await findMaker(map.id);

  if (maker && maker.sourceIds.length > 0) {
    const text = await loadOwnMaterialText({
      query: maker.words ?? map.title,
      sourceIds: maker.sourceIds,
    });

    if (!text) {
      throw new Error(`Mind map ${map.id}'s material has no readable text.`);
    }

    return { material: { language: map.language, request: maker.words, text } };
  }

  return {
    topic: { language: map.language, request: maker?.words, scope: map.scope, title: map.title },
  };
}

/** Workflow bridge, not authorization; requires an admitted run and keeps existing text on retries. */
export async function writeStandaloneMindMapStructure({
  analytics,
  mindMapId,
}: {
  analytics: MindMapAnalytics;
  mindMapId: string;
}): Promise<boolean> {
  const map = await findMap(mindMapId);

  if (!map) {
    return false;
  }

  const claimed = await holdDrawing({
    id: mindMapId,
    kind: "standalone",
    map,
    rows: mapRows(mindMapId),
    runId: analytics.runId,
  });

  if (!claimed) {
    return false;
  }

  if (map.structure) {
    return true;
  }

  const { data, provenance } = await generateMindMapStructure({
    analytics: toDrawingContext({ analytics, libraryOnly: false }),
    ...(await buildStructureSource(map)),
  });

  // A map of material is titled by what it covers; a topic keeps the title it was found by.
  const retitle = !map.title.trim();
  const title = retitle ? data.title : map.title;

  await db
    .update(tables.mindMaps)
    .set({
      model: provenance.model,
      promptVersion: provenance.promptVersion,
      structure: data,
      ...(retitle && { normalizedTitle: normalizeString(title), title }),
    })
    .where(matching.mindMaps({ id: mindMapId, runId: analytics.runId }));

  return true;
}

/** Workflow bridge: claims a fixed outline's owed redraw for runId unless another live run owns the map. */
export function claimStandaloneMindMapRedraw({
  isRunActive,
  mindMapId,
  runId,
}: {
  isRunActive: (runId: string) => Promise<boolean>;
  mindMapId: string;
  runId: string;
}): Promise<boolean> {
  return claimRedraw({ isRunActive, rows: mapRows(mindMapId), runId });
}

/** Workflow bridge; one model call. Store in a separate durable step to avoid paying twice. */
export function drawStandaloneMindMap({
  analytics,
  corrections,
  mindMapId,
}: {
  analytics: MindMapAnalytics;
  corrections?: readonly string[];
  mindMapId: string;
}): Promise<DrawnMindMap | null> {
  return drawMap({ analytics, corrections, rows: mapRows(mindMapId) });
}

export function showStandaloneMindMap({
  drawn,
  mindMapId,
  runId,
}: {
  drawn: DrawnMindMap | null;
  mindMapId: string;
  runId: string;
}): Promise<void> {
  return showMap({ drawn, rows: mapRows(mindMapId), runId });
}

export function checkStandaloneMindMapImage({
  analytics,
  candidate,
  mindMapId,
}: {
  analytics: MindMapAnalytics;
  candidate?: MindMapCandidate;
  mindMapId: string;
}): Promise<MindMapImageCheck> {
  return checkMapImage({ analytics, candidate, rows: mapRows(mindMapId) });
}

export function saveStandaloneMindMapCandidate({
  drawn,
  mindMapId,
  runId,
}: {
  drawn: DrawnMindMap | null;
  mindMapId: string;
  runId: string;
}): Promise<MindMapCandidate | null> {
  return saveCandidate({ drawn, rows: mapRows(mindMapId), runId });
}

export function showStandaloneMindMapCandidate({
  candidate,
  mindMapId,
  runId,
}: {
  candidate: MindMapCandidate;
  mindMapId: string;
  runId: string;
}): Promise<void> {
  return showCandidate({ candidate, rows: mapRows(mindMapId), runId });
}

export function removeStandaloneMindMapImage({
  imageUrl,
  mindMapId,
  runId,
}: {
  imageUrl: string;
  mindMapId: string;
  runId: string;
}): Promise<void> {
  return removeMapImage({ imageUrl, rows: mapRows(mindMapId), runId });
}

/** Workflow bridge: the run that drew the map finishes it once its picture's check is done. */
export async function finishStandaloneMindMap({
  mindMapId,
  runId,
}: {
  mindMapId: string;
  runId: string;
}): Promise<void> {
  const map = await findMap(mindMapId);
  const parsed = mindMapStructureSchema.safeParse(map?.structure);

  await db
    .update(tables.mindMaps)
    .set({ redrawOwedAt: null, status: parsed.success ? "completed" : "failed" })
    .where(matching.mindMaps({ id: mindMapId, runId, status: "running" }));

  await updateMindMapListing(mindMapId);
}

/** Workflow bridge: runId must still own the map. A failed redraw keeps the fixed outline. */
export async function failStandaloneMindMap({
  mindMapId,
  runId,
}: {
  mindMapId: string;
  runId: string;
}): Promise<void> {
  await db
    .update(tables.mindMaps)
    .set({ redrawOwedAt: null, status: "completed" })
    .where(matching.mindMaps({ id: mindMapId, redrawOwedAt: { isNotNull: true }, runId }));

  await db
    .update(tables.mindMaps)
    .set({ status: "failed" })
    .where(matching.mindMaps({ id: mindMapId, runId, status: "running" }));
}

/** Includes maps a live run still redraws, which a start under the map's run token joins. */
export async function listOwedStandaloneMindMapRedraws(): Promise<string[]> {
  const rows = await db.query.mindMaps.findMany({
    columns: { id: true },
    limit: 100,
    orderBy: { redrawOwedAt: "asc" },
    where: { redrawOwedAt: { isNotNull: true } },
  });

  return rows.map((row) => row.id);
}
