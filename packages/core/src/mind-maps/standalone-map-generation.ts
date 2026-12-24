import "server-only";
import { mindMapStructureSchema } from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { generateMindMapStructure } from "@zoonk/ai/tasks/mind-maps/mind-map-structure";
import { and, listOf, prisma } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { loadOwnMaterialText } from "../library/sources/own-material-text";
import { type DrawingRows } from "./_utils/drawing-rows";
import {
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
  return prisma.orm.public.MindMap.where({ id: mindMapId }).first();
}

/** A standalone map's run finishes the map itself, after its picture's check. */
function mapRows(mindMapId: string): DrawingRows {
  return {
    find: async () => {
      const map = await findMap(mindMapId);
      return map && { ...map, keepRunning: true, libraryOnly: false, shownAfterCheck: true };
    },
    label: `Mind map ${mindMapId}`,
    update: ({ data, triesRedraw = false, where }) =>
      prisma.orm.public.MindMap.where({ id: mindMapId })
        .where(where)
        .updateAndCount((row, { fns }) => ({
          ...data,
          ...(triesRedraw && { redrawAttempts: fns.add(row.redrawAttempts, 1) }),
        })),
  };
}

async function findMaker(mindMapId: string) {
  return prisma.orm.public.LearnerMindMap.where({ mindMapId, origin: "made" })
    .orderBy((row) => row.createdAt.asc())
    .select("sourceIds", "words")
    .first();
}

async function buildStructureSource(map: MapRow) {
  if (map.visibility === "public") {
    return { topic: { language: map.language, scope: map.scope, title: map.title } };
  }

  const maker = await findMaker(map.id);
  const sourceIds = listOf(maker?.sourceIds ?? null);

  if (maker && sourceIds.length > 0) {
    const text = await loadOwnMaterialText({ query: maker.words ?? map.title, sourceIds });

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

  await prisma.orm.public.MindMap.where({ id: mindMapId, runId: analytics.runId }).updateAndCount({
    model: provenance.model,
    promptVersion: provenance.promptVersion,
    structure: data,
    ...(retitle && { normalizedTitle: normalizeString(title), title }),
  });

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

  await prisma.orm.public.MindMap.where({ id: mindMapId, runId, status: "running" }).updateAndCount(
    { redrawOwedAt: null, status: parsed.success ? "completed" : "failed" },
  );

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
  await prisma.orm.public.MindMap.where((row) =>
    and(row.id.eq(mindMapId), row.redrawOwedAt.isNotNull(), row.runId.eq(runId)),
  ).updateAndCount({ redrawOwedAt: null, status: "completed" });

  await prisma.orm.public.MindMap.where({ id: mindMapId, runId, status: "running" }).updateAndCount(
    { status: "failed" },
  );
}

/** Includes maps a live run still redraws, which a start under the map's run token joins. */
export async function listOwedStandaloneMindMapRedraws(): Promise<string[]> {
  const rows = await prisma.orm.public.MindMap.where((row) => row.redrawOwedAt.isNotNull())
    .orderBy((row) => row.redrawOwedAt.asc())
    .limit(100)
    .select("id")
    .all();

  return rows.map((row) => row.id);
}
