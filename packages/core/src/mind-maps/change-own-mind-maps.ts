import "server-only";
import { found as foundRow, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { deleteStoredFile } from "../files/delete-stored-file";
import { getSession } from "../users/get-session";
import { updateMindMapListing } from "./_utils/map-listing";
import { toOwnMindMapView } from "./_utils/own-map-view";
import { createShareCode } from "./_utils/share-code";
import { type MindMapShare, type OwnMindMapView } from "./own-map-contract";

type Missing = { status: "notFound" | "unauthorized" };

async function findOwnRow(id: string) {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" } as const;
  }

  const row = isUuid(id)
    ? await prisma.orm.public.LearnerMindMap.where({ id, userId: session.user.id })
        .include("mindMap", (mindMap) => mindMap.select("id", "ownerId", "slug", "visibility"))
        .first()
    : null;

  return row
    ? ({ row, status: "ready", userId: session.user.id } as const)
    : ({ status: "notFound" } as const);
}

/**
 * Takes the map out of the learner's list. Nobody owns a public map, so it stays for everyone
 * else; a private map of theirs goes with its picture, outline and share link. The material it was
 * made from belongs to their library and stays there.
 */
export async function deleteOwnMindMap(id: string): Promise<Missing | { status: "ready" }> {
  const found = await findOwnRow(id);

  if (found.status !== "ready") {
    return found;
  }

  const { row, userId } = found;
  const map = row.mindMap;

  if (!map || map.visibility === "public" || map.ownerId !== userId) {
    await prisma.orm.public.LearnerMindMap.where(
      map ? { mindMapId: map.id, userId } : { id: row.id, userId },
    ).deleteAndCount();

    return { status: "ready" };
  }

  const deleted = await prisma.transaction(async (transaction) => {
    await transaction.orm.public.LearnerMindMap.where({
      mindMapId: map.id,
      userId,
    }).deleteAndCount();

    return foundRow(
      transaction.orm.public.MindMap.where({ id: map.id })
        .select("imageUrl", "thumbnailUrl")
        .deleteAll(),
    );
  });

  await Promise.all(
    [deleted.imageUrl, deleted.thumbnailUrl].flatMap((url) =>
      url ? [deleteStoredFile({ url })] : [],
    ),
  );

  return { status: "ready" };
}

/**
 * A public map is shared by its page's address; a private one by a link with a code only it
 * opens, made once and kept until the learner stops sharing.
 */
export async function shareOwnMindMap(
  id: string,
): Promise<Missing | (MindMapShare & { status: "ready" })> {
  const found = await findOwnRow(id);

  if (found.status !== "ready" || !found.row.mindMap) {
    return found.status === "ready" ? { status: "notFound" } : found;
  }

  const map = found.row.mindMap;

  if (map.visibility === "public") {
    return { shareCode: null, slug: map.slug, status: "ready" };
  }

  if (map.ownerId !== found.userId) {
    return { status: "notFound" };
  }

  await prisma.orm.public.MindMap.where({ id: map.id, shareCode: null }).updateAndCount({
    shareCode: createShareCode(),
  });

  const shared = await prisma.orm.public.MindMap.where({ id: map.id })
    .select("shareCode")
    .firstOrThrow();

  return { shareCode: shared.shareCode, slug: null, status: "ready" };
}

/** The link, its picture, thumbnail and download stop opening at once; sharing again makes a new link. */
export async function stopSharingOwnMindMap(id: string): Promise<Missing | { status: "ready" }> {
  const found = await findOwnRow(id);

  if (found.status !== "ready") {
    return found;
  }

  const map = found.row.mindMap;

  if (map?.visibility === "private" && map.ownerId === found.userId) {
    await foundRow(prisma.orm.public.MindMap.where({ id: map.id }).updateAll({ shareCode: null }));
  }

  return { status: "ready" };
}

export type SavedPublicMindMap = Missing | { mindMap: OwnMindMapView; status: "ready" };

/** Free: keeps a public map in the learner's list, once however often it's saved. */
export async function savePublicMindMap(slug: string): Promise<SavedPublicMindMap> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const map = await prisma.orm.public.MindMap.where({ slug, visibility: "public" })
    .select("id", "language", "title")
    .first();

  if (!map) {
    return { status: "notFound" };
  }

  const userId = session.user.id;
  const clientKey = `saved:${map.id}`;

  // Skips the row a save sent at the same moment already wrote, so both answer with one map.
  await prisma.orm.public.LearnerMindMap.createAndCount(
    [
      {
        clientKey,
        inputHash: clientKey,
        language: map.language,
        mindMapId: map.id,
        origin: "saved",
        status: "linked",
        title: map.title,
        userId,
      },
    ],
    { onConflict: "skip" },
  );

  const row = await prisma.orm.public.LearnerMindMap.where({ clientKey, userId })
    .include("mindMap")
    .firstOrThrow();

  await updateMindMapListing(map.id);

  return { mindMap: await toOwnMindMapView({ row }), status: "ready" };
}
