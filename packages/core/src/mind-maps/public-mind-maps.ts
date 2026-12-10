import "server-only";
import { get } from "@vercel/blob";
import { prisma } from "@zoonk/db";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";
import { toMindMapOutline } from "./_utils/mind-map-view";
import { getMapProgress, toCheckedImage } from "./_utils/own-map-view";
import {
  mindMapShareCodeSchema,
  type PublicMindMapView,
  type SharedMindMapView,
} from "./own-map-contract";

/** A map that failed to draw has no page; one on its way shows what's written so far. */
function toPageStatus(status: ReturnType<typeof getMapProgress>) {
  return status === "failed" ? null : status;
}

export type PublicMindMapResult =
  | { mindMap: PublicMindMapView; status: "ready" }
  | { status: "notFound" };

/** A shared topic map anyone can open, with no session. Private maps have no slug. */
export async function getPublicMindMap(slug: string): Promise<PublicMindMapResult> {
  const map = await prisma.mindMap.findUnique({ where: { slug, visibility: "public" } });
  const status = map && toPageStatus(getMapProgress({ map, now: new Date() }));

  if (!map?.slug || !status) {
    return { status: "notFound" };
  }

  return {
    mindMap: {
      image: toCheckedImage(map),
      indexable: map.listedAt !== null,
      language: map.language,
      outline: toMindMapOutline(map.structure),
      slug: map.slug,
      status,
      title: map.title,
    },
    status: "ready",
  };
}

async function findSharedMap(code: string) {
  if (!mindMapShareCodeSchema.safeParse(code).success) {
    return null;
  }

  return prisma.mindMap.findUnique({ where: { shareCode: code, visibility: "private" } });
}

export type SharedMindMapResult =
  | { mindMap: SharedMindMapView; status: "ready" }
  | { status: "notFound" };

/**
 * A private map someone shared by link: its title, outline and picture only, never who made it,
 * what they typed or the material it came from. Stops opening the moment sharing stops.
 */
export async function getSharedMindMap(code: string): Promise<SharedMindMapResult> {
  const map = await findSharedMap(code);
  const status = map && toPageStatus(getMapProgress({ map, now: new Date() }));

  if (!map || !status) {
    return { status: "notFound" };
  }

  const image = toCheckedImage(map);

  return {
    mindMap: {
      image: image && { height: image.height, width: image.width },
      outline: toMindMapOutline(map.structure),
      status,
      title: map.title,
    },
    status: "ready",
  };
}

export type SharedMindMapImage =
  | { status: "notFound" }
  | { etag: string; status: "notModified" }
  | { contentType: string; etag: string; status: "ready"; stream: ReadableStream<Uint8Array> };

/**
 * The picture of a shared private map, full size or small, read through its share code each time,
 * so a link stops showing it, its thumbnail and its download as soon as sharing stops.
 */
export async function readSharedMindMapImage({
  code,
  ifNoneMatch,
  size,
}: {
  code: string;
  ifNoneMatch: string | null;
  size: "full" | "thumbnail";
}): Promise<SharedMindMapImage> {
  const map = await findSharedMap(code);
  const image = map && toCheckedImage(map);

  if (!image) {
    return { status: "notFound" };
  }

  const result = await get(size === "thumbnail" ? image.thumbnailUrl : image.url, {
    access: "private",
    ifNoneMatch: ifNoneMatch ?? undefined,
    ...getPrivateBlobStore(),
  });

  if (!result) {
    return { status: "notFound" };
  }

  if (result.stream === null) {
    return { etag: result.blob.etag, status: "notModified" };
  }

  return {
    contentType: result.blob.contentType,
    etag: result.blob.etag,
    status: "ready",
    stream: result.stream,
  };
}
