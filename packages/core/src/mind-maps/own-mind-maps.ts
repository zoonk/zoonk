import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { getSession } from "../users/get-session";
import { ownMapInclude, toOwnMindMapView, toOwnMindMapViews } from "./_utils/own-map-view";
import { type OwnMindMapView } from "./own-map-contract";

export type OwnMindMapResult =
  | { mindMap: OwnMindMapView; status: "ready" }
  | { status: "notFound" | "unauthorized" };

/**
 * The learner's own map: its waiting state and its result at one address. Another account's map,
 * private or not, isn't found, the same as an id that names nothing. Uncached: clients poll it.
 */
export async function getOwnMindMap(id: string): Promise<OwnMindMapResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const row = isUuid(id)
    ? await prisma.learnerMindMap.findFirst({
        include: ownMapInclude,
        where: { id, userId: session.user.id },
      })
    : null;

  if (!row) {
    return { status: "notFound" };
  }

  return { mindMap: await toOwnMindMapView({ now: new Date(), row }), status: "ready" };
}

export type OwnMindMapsResult =
  | { mindMaps: OwnMindMapView[]; status: "ready" }
  | { status: "unauthorized" };

/** Each map once, as the learner's newest row for it; requests that made no map aren't listed. */
export async function listOwnMindMaps(): Promise<OwnMindMapsResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const rows = await prisma.learnerMindMap.findMany({
    include: ownMapInclude,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    where: { status: { in: ["reading", "linked"] }, userId: session.user.id },
  });

  const seen = new Set<string>();

  const listed = rows.filter((row) => {
    if (!row.mindMapId) {
      return row.status === "reading";
    }

    if (seen.has(row.mindMapId)) {
      return false;
    }

    seen.add(row.mindMapId);
    return true;
  });

  return { mindMaps: await toOwnMindMapViews({ now: new Date(), rows: listed }), status: "ready" };
}

export type SavedMindMapResult =
  | { mindMapId: string | null; status: "ready" }
  | { status: "unauthorized" };

/**
 * The learner's own row for one public map in their list, which removing it takes; null when it
 * isn't there. Only that row is read, for a public map's page to ask after it shows.
 */
export async function findSavedMindMap(slug: string): Promise<SavedMindMapResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const row = await prisma.learnerMindMap.findFirst({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true },
    where: { mindMap: { slug, visibility: "public" }, status: "linked", userId: session.user.id },
  });

  return { mindMapId: row?.id ?? null, status: "ready" };
}
