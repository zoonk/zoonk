import "server-only";
import { readMindMapRequest } from "@zoonk/ai/tasks/mind-maps/mind-map-request";
import { type MindMapRequestReading } from "@zoonk/ai/tasks/mind-maps/mind-map-request-schema";
import { db, matching, tables } from "@zoonk/db";
import { resolveLibraryIdentity } from "../library/identity/resolve-library-identity";
import { type MindMapAnalytics, toDrawingContext } from "./_utils/map-drawing";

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
  const row = await db.query.learnerMindMaps.findFirst({ where: { id: learnerMapId } });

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
  await db
    .update(tables.learnerMindMaps)
    .set({ runId })
    .where(matching.learnerMindMaps({ id: learnerMapId, runId: { isNull: true } }));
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

  await db
    .update(tables.learnerMindMaps)
    .set(data.scope === "refused" ? { status: "refused" } : { title: data.title || null })
    .where(matching.learnerMindMaps({ id: request.id, status: "reading" }));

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
    // Its title and scope were read from a learner's words: no provider that trains on prompts.
    analytics: toDrawingContext({ analytics, libraryOnly: false }),
    request: { kind: "mindMap", language, scope: reading.scopeLine, title: reading.title },
    searchTerms: reading.searchTerms,
  });

  const candidateIds = resolution.verdicts
    .toSorted((first, second) => second.probability - first.probability)
    .map((verdict) => verdict.id);

  if (resolution.kind === "generate") {
    const near = await db.query.mindMaps.findMany({
      columns: { id: true },
      where: { id: { in: [...candidateIds] }, slug: { isNotNull: true }, visibility: "public" },
    });

    const nearIds = new Set(near.map((map) => map.id));

    return {
      kind: "none",
      nearMapIds: candidateIds.filter((id) => nearIds.has(id)).slice(0, NEAR_MATCHES),
    };
  }

  const map = await db.query.mindMaps.findFirst({
    columns: { id: true },
    where: { id: resolution.id, visibility: "public" },
  });

  return map ? { id: map.id, kind: "map" } : { id: resolution.id, kind: "chapter" };
}

/** Workflow bridge: a request whose run failed before it reached a map. */
export async function failMindMapRequest(learnerMapId: string): Promise<void> {
  await db
    .update(tables.learnerMindMaps)
    .set({ status: "failed" })
    .where(matching.learnerMindMaps({ id: learnerMapId, status: "reading" }));
}
