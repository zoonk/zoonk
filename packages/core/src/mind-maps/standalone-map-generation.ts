import "server-only";
import { readMindMapRequest } from "@zoonk/ai/tasks/mind-maps/mind-map-request";
import { type MindMapRequestReading } from "@zoonk/ai/tasks/mind-maps/mind-map-request-schema";
import { mindMapStructureSchema } from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { generateMindMapStructure } from "@zoonk/ai/tasks/mind-maps/mind-map-structure";
import { type LearnerMindMapOrigin, type MindMap, type TransactionClient, prisma } from "@zoonk/db";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { normalizeString, pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../cache/tags";
import { getEntitlementViewerFor } from "../entitlements/_utils/entitlement-viewer";
import { claimUsageInWrite } from "../entitlements/claim-usage";
import { isRefusedUsage } from "../entitlements/contract";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import {
  adoptableChapterMapWhere,
  getMindMapIdentityKey,
} from "../library/identity/kinds/mind-map-identity";
import { resolveLibraryIdentity } from "../library/identity/resolve-library-identity";
import { loadOwnMaterialText } from "../library/sources/own-material-text";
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
import { isRunActive } from "./_utils/mind-map-view";

export type { MindMapAnalytics } from "./_utils/map-drawing";

/** How many maps close to a request the "not drawn yet" answer offers. */
const NEAR_MATCHES = 3;

export type MindMapRequestFacts = {
  id: string;
  language: string;
  mindMapId: string | null;
  sourceIds: string[];
  status: "linked" | "reading" | "settled";
  userId: string;
  words: string | null;
};

/** Workflow bridge, not authorization: the request was admitted by its learner's POST. */
export async function loadMindMapRequest(
  learnerMapId: string,
): Promise<MindMapRequestFacts | null> {
  const row = await prisma.learnerMindMap.findUnique({ where: { id: learnerMapId } });

  if (!row) {
    return null;
  }

  return {
    id: row.id,
    language: row.language,
    mindMapId: row.mindMapId,
    sourceIds: row.sourceIds,
    status: row.status === "reading" || row.status === "linked" ? row.status : "settled",
    userId: row.userId,
    words: row.words,
  };
}

/** The run a client follows while the request is read: kept once, by the first run. */
export async function recordMindMapRequestRun({
  learnerMapId,
  runId,
}: {
  learnerMapId: string;
  runId: string;
}): Promise<void> {
  await prisma.learnerMindMap.updateMany({
    data: { runId },
    where: { id: learnerMapId, runId: null },
  });
}

/** Workflow bridge; one model call. The learner's words reach only this call and their own row. */
export async function readMindMapRequestFor({
  analytics,
  request,
}: {
  analytics: MindMapAnalytics;
  request: MindMapRequestFacts;
}): Promise<MindMapRequestReading> {
  const { data } = await readMindMapRequest({
    analytics: toDrawingContext({ analytics, libraryOnly: false }),
    language: request.language,
    words: request.words ?? "",
  });

  await prisma.learnerMindMap.updateMany({
    data: data.scope === "refused" ? { status: "refused" } : { title: data.title || null },
    where: { id: request.id, status: "reading" },
  });

  return data;
}

export type MindMapMatch =
  | { kind: "chapter"; id: string }
  | { kind: "map"; id: string }
  | { kind: "none"; nearMapIds: string[] };

/**
 * Workflow bridge; at most one model call, the fit decision, since the reading wrote the search
 * terms. Only the title and scope line the reading wrote are searched with, never the words.
 */
export async function matchMindMapRequest({
  analytics,
  language,
  reading,
}: {
  analytics: MindMapAnalytics;
  language: string;
  reading: MindMapRequestReading;
}): Promise<MindMapMatch> {
  const resolution = await resolveLibraryIdentity({
    analytics: toDrawingContext({ analytics, libraryOnly: true }),
    request: { kind: "mindMap", language, scope: reading.scopeLine, title: reading.title },
    searchTerms: reading.searchTerms,
  });

  const candidateIds = resolution.verdicts
    .toSorted((first, second) => second.probability - first.probability)
    .map((verdict) => verdict.id);

  if (resolution.kind === "generate") {
    const near = await prisma.mindMap.findMany({
      select: { id: true },
      where: { id: { in: candidateIds }, slug: { not: null }, visibility: "public" },
    });

    const nearIds = new Set(near.map((map) => map.id));

    return {
      kind: "none",
      nearMapIds: candidateIds.filter((id) => nearIds.has(id)).slice(0, NEAR_MATCHES),
    };
  }

  const map = await prisma.mindMap.findFirst({
    select: { id: true },
    where: { id: resolution.id, visibility: "public" },
  });

  return map ? { id: map.id, kind: "map" } : { id: resolution.id, kind: "chapter" };
}

async function pickSlug({
  title,
  transaction,
}: {
  title: string;
  transaction: TransactionClient;
}): Promise<string> {
  const base = toSlug(title) || "mind-map";

  const taken = await transaction.mindMap.findMany({
    select: { slug: true },
    where: { slug: { startsWith: base } },
  });

  return pickAvailableSlug({ base, taken: taken.flatMap((row) => row.slug ?? []) });
}

/**
 * Workflow bridge, no model call: copies a public chapter's finished, checked map into a public
 * map. The chapter's eligibility is read again here, so a chapter that became private or whose map
 * changed since it was matched is never copied. Null when it no longer qualifies.
 */
export async function adoptChapterMindMap({
  chapterId,
  language,
  reading,
}: {
  chapterId: string;
  language: string;
  reading: MindMapRequestReading;
}): Promise<string | null> {
  return prisma.$transaction(async (transaction) => {
    const adopted = await transaction.mindMap.findUnique({
      select: { id: true },
      where: { chapterId },
    });

    if (adopted) {
      return adopted.id;
    }

    const source = await transaction.chapterMindMap.findFirst({
      where: { ...adoptableChapterMapWhere({ language }), chapterId },
    });

    if (!source?.structure) {
      return null;
    }

    const identityKey = getMindMapIdentityKey(reading.title);

    await transaction.mindMap.createMany({
      data: {
        chapterId,
        generatedAt: source.generatedAt,
        identityKey,
        imageCheckedAt: source.imageCheckedAt,
        imageHeight: source.imageHeight,
        imageModel: source.imageModel,
        imageUrl: source.imageUrl,
        imageWidth: source.imageWidth,
        language,
        listable: reading.listable,
        model: source.model,
        normalizedTitle: normalizeString(reading.title),
        promptVersion: source.promptVersion,
        scope: reading.scopeLine,
        slug: await pickSlug({ title: reading.title, transaction }),
        status: "completed",
        structure: source.structure,
        thumbnailUrl: source.thumbnailUrl,
        title: reading.title,
        visibility: "public",
      },
      skipDuplicates: true,
    });

    const map = await transaction.mindMap.findUnique({
      select: { id: true },
      where: { languageIdentity: { identityKey, language }, ownerId: null, visibility: "public" },
    });

    return map?.id ?? null;
  });
}

/** A new map for this request: a shared topic, or one private to the learner. */
export type MindMapTarget =
  | { kind: "existing"; mindMapId: string }
  | { kind: "public"; nearMapIds: string[]; reading: MindMapRequestReading }
  | { kind: "private"; reading: MindMapRequestReading };

export type MindMapAdmission =
  | { draw: boolean; mindMapId: string; status: "linked" }
  | { status: "notDrawn" }
  | { status: "settled" };

async function insertTarget({
  language,
  target,
  transaction,
  userId,
}: {
  language: string;
  target: Exclude<MindMapTarget, { kind: "existing" }>;
  transaction: TransactionClient;
  userId: string;
}): Promise<MindMap> {
  const { reading } = target;
  const isPublic = target.kind === "public";
  const normalizedTitle = getMindMapIdentityKey(reading.title);

  const identityKey = isPublic
    ? normalizedTitle
    : scopeIdentityKey({ key: normalizedTitle, ownerId: userId });

  await transaction.mindMap.createMany({
    data: {
      identityKey,
      language,
      listable: isPublic && reading.listable,
      normalizedTitle,
      ownerId: isPublic ? null : userId,
      scope: reading.scopeLine,
      slug: isPublic ? await pickSlug({ title: reading.title, transaction }) : null,
      title: reading.title,
      visibility: isPublic ? "public" : "private",
    },
    skipDuplicates: true,
  });

  const owner = isPublic ? null : userId;

  // The key's owner is checked too, so no title can ever name another learner's private map.
  const [map] = await transaction.$queryRaw<MindMap[]>`
    SELECT id FROM mind_maps
    WHERE identity_key = ${identityKey}
      AND language = ${language}
      AND owner_id IS NOT DISTINCT FROM ${owner}::uuid
      AND visibility = ${isPublic ? "public" : "private"}::"LibraryVisibility"
    FOR UPDATE`;

  if (!map) {
    throw new Error("A mind map's key belongs to another map.");
  }

  return transaction.mindMap.findUniqueOrThrow({ where: { id: map.id } });
}

async function lockExisting(transaction: TransactionClient, mindMapId: string) {
  await transaction.$queryRaw`SELECT id FROM mind_maps WHERE id = ${mindMapId}::uuid FOR UPDATE`;
  return transaction.mindMap.findUniqueOrThrow({ where: { id: mindMapId } });
}

function isDrawnOrDrawing({ map, now }: { map: MindMap; now: Date }): boolean {
  if (map.status === "completed") {
    return true;
  }

  return map.status === "running" && isRunActive({ now, row: map });
}

function linkRequest({
  mindMap,
  origin,
  requestId,
  transaction,
}: {
  mindMap: MindMap;
  origin: LearnerMindMapOrigin;
  requestId: string;
  transaction: TransactionClient;
}) {
  return transaction.learnerMindMap.updateMany({
    data: { mindMapId: mindMap.id, origin, status: "linked", title: mindMap.title },
    where: { id: requestId, status: "reading" },
  });
}

/**
 * Workflow bridge, no model call. A map that's drawn or being drawn is joined free, whoever asked
 * for it first. Otherwise its drawing is claimed against the learner's mind maps in the same write
 * that inserts it under its unique key, so two requests for one topic draw it once, and a refused
 * claim leaves no map behind: the request ends not drawn, offering the maps closest to it.
 */
export async function admitMindMapRequest({
  request,
  target,
}: {
  request: MindMapRequestFacts;
  target: MindMapTarget;
}): Promise<MindMapAdmission> {
  const now = new Date();

  const admission = await writeLearnerChange<MindMapAdmission>(
    { userId: request.userId },
    async (transaction) => {
      const current = await transaction.learnerMindMap.findUnique({
        select: { status: true },
        where: { id: request.id },
      });

      if (current?.status !== "reading") {
        return unchanged({ status: "settled" as const });
      }

      const mindMap =
        target.kind === "existing"
          ? await lockExisting(transaction, target.mindMapId)
          : await insertTarget({
              language: request.language,
              target,
              transaction,
              userId: request.userId,
            });

      if (isDrawnOrDrawing({ map: mindMap, now })) {
        await linkRequest({ mindMap, origin: "reused", requestId: request.id, transaction });
        return { draw: false, mindMapId: mindMap.id, status: "linked" as const };
      }

      const viewer = await getEntitlementViewerFor(request.userId, transaction);

      if (!viewer) {
        return unchanged({ status: "settled" as const });
      }

      const { decision } = await claimUsageInWrite({
        kind: "mindMap",
        targetId: mindMap.id,
        transaction,
        viewer,
      });

      if (isRefusedUsage(decision)) {
        return unchanged({ status: "notDrawn" as const });
      }

      await transaction.mindMap.update({
        data: { runId: null, status: "running", updatedAt: now },
        where: { id: mindMap.id },
      });

      await linkRequest({ mindMap, origin: "made", requestId: request.id, transaction });
      return { draw: true, mindMapId: mindMap.id, status: "linked" as const };
    },
  );

  if (admission.status === "notDrawn") {
    await prisma.learnerMindMap.updateMany({
      data: { nearMapIds: target.kind === "public" ? target.nearMapIds : [], status: "notDrawn" },
      where: { id: request.id, status: "reading" },
    });
  }

  if (admission.status === "linked") {
    revalidateCacheTags([getAllowanceCacheTag(request.userId)]);
    await updateMindMapListing(admission.mindMapId);
  }

  return admission;
}

/** Workflow bridge: a request whose run failed before it reached a map. */
export async function failMindMapRequest(learnerMapId: string): Promise<void> {
  await prisma.learnerMindMap.updateMany({
    data: { status: "failed" },
    where: { id: learnerMapId, status: "reading" },
  });
}

/**
 * A public map gets a page in search engines once it's fit to list, its picture passed its check
 * and a second account asked for it, so one person's request never publishes a page by itself.
 */
export async function updateMindMapListing(mindMapId: string): Promise<void> {
  const map = await prisma.mindMap.findUnique({
    select: { imageCheckedAt: true, listable: true, listedAt: true, visibility: true },
    where: { id: mindMapId },
  });

  if (!map || map.listedAt || !map.listable || !map.imageCheckedAt || map.visibility !== "public") {
    return;
  }

  const askers = await prisma.learnerMindMap.findMany({
    distinct: ["userId"],
    select: { userId: true },
    take: 2,
    where: { mindMapId },
  });

  if (askers.length >= 2) {
    await prisma.mindMap.updateMany({
      data: { listedAt: new Date() },
      where: { id: mindMapId, listedAt: null },
    });
  }
}

type MapRow = NonNullable<Awaited<ReturnType<typeof findMap>>>;

function findMap(mindMapId: string) {
  return prisma.mindMap.findUnique({ where: { id: mindMapId } });
}

/** A standalone map's run finishes the map itself, after its picture's check. */
function mapRows(mindMapId: string): DrawingRows {
  return {
    find: async () => {
      const map = await findMap(mindMapId);
      return map && { ...map, keepRunning: true, libraryOnly: false };
    },
    label: `Mind map ${mindMapId}`,
    update: ({ data, where }) =>
      prisma.mindMap.updateMany({ data, where: { ...where, id: mindMapId } }),
  };
}

async function findMaker(mindMapId: string) {
  return prisma.learnerMindMap.findFirst({
    orderBy: { createdAt: "asc" },
    select: { sourceIds: true, words: true },
    where: { mindMapId, origin: "made" },
  });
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

  const claimed = await prisma.mindMap.updateMany({
    data: { runId: analytics.runId },
    where: { OR: [{ runId: null }, { runId: analytics.runId }], id: mindMapId, status: "running" },
  });

  if (claimed.count === 0) {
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

  await prisma.mindMap.updateMany({
    data: {
      model: provenance.model,
      promptVersion: provenance.promptVersion,
      structure: data,
      ...(retitle && { normalizedTitle: normalizeString(title), title }),
    },
    where: { id: mindMapId, runId: analytics.runId },
  });

  return true;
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
  mindMapId,
}: {
  analytics: MindMapAnalytics;
  mindMapId: string;
}): Promise<MindMapImageCheck> {
  return checkMapImage({ analytics, rows: mapRows(mindMapId) });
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

  await prisma.mindMap.updateMany({
    data: { status: parsed.success ? "completed" : "failed" },
    where: { id: mindMapId, runId, status: "running" },
  });

  await updateMindMapListing(mindMapId);
}

/** Workflow bridge: runId must still own the map. */
export async function failStandaloneMindMap({
  mindMapId,
  runId,
}: {
  mindMapId: string;
  runId: string;
}): Promise<void> {
  await prisma.mindMap.updateMany({
    data: { status: "failed" },
    where: { OR: [{ runId }, { runId: null }], id: mindMapId, status: "running" },
  });
}
