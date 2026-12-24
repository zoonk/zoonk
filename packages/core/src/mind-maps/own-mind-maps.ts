import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { getSession } from "../users/get-session";
import { toOwnMindMapView, toOwnMindMapViews } from "./_utils/own-map-view";
import { type OwnMindMapView } from "./own-map-contract";

export type OwnMindMapResult =
  | { mindMap: OwnMindMapView; status: "ready" }
  | { status: "notFound" | "unauthorized" };

/**
 * The learner's own map: its waiting state and its result at one address. Another account's map,
 * private or not, isn't found, the same as an id that names nothing.
 */
export async function getOwnMindMap(id: string): Promise<OwnMindMapResult> {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const row = isUuid(id)
    ? await prisma.orm.public.LearnerMindMap.where({ id, userId: session.user.id })
        .include("mindMap")
        .first()
    : null;

  if (!row) {
    return { status: "notFound" };
  }

  return { mindMap: await toOwnMindMapView({ row }), status: "ready" };
}

export type OwnMindMapsResult =
  | { mindMaps: OwnMindMapView[]; status: "ready" }
  | { status: "unauthorized" };

/** Each map once, as the learner's newest row for it; requests that made no map aren't listed. */
export async function listOwnMindMaps(): Promise<OwnMindMapsResult> {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const rows = await prisma.orm.public.LearnerMindMap.where({ userId: session.user.id })
    .where((row) => row.status.in(["reading", "linked"]))
    .orderBy([(row) => row.createdAt.desc(), (row) => row.id.desc()])
    .include("mindMap")
    .all();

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

  return { mindMaps: await toOwnMindMapViews({ rows: listed }), status: "ready" };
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

  const row = await prisma.orm.public.LearnerMindMap.where({
    status: "linked",
    userId: session.user.id,
  })
    .where((linked) => linked.mindMap.some({ slug, visibility: "public" }))
    .orderBy([(linked) => linked.createdAt.desc(), (linked) => linked.id.desc()])
    .select("id")
    .first();

  return { mindMapId: row?.id ?? null, status: "ready" };
}
