import "server-only";
import { get } from "@vercel/blob";
import { prisma } from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { mediaResponse } from "@zoonk/utils/media-response";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";
import { isOwnPrivateFile, isPrivateAudioPath } from "@zoonk/utils/user-blobs";
import { teamRowsVisibleTo } from "../library/_utils/content-organization";
import { unexpiredTakesWhere } from "../spoken-takes/_utils/kept-recordings";
import { getSession } from "../users/get-session";

export type OwnFile =
  | { status: "unauthorized" }
  | { status: "notFound" }
  | { etag: string; status: "notModified" }
  | { contentType: string; etag: string; status: "ready"; stream: ReadableStream<Uint8Array> };

type ServedOwnFile = Extract<OwnFile, { status: "notModified" | "ready" }>;

/** Private files may be cached only by the browser, which must revalidate with the owner's session. */
const OWN_FILE_CACHE_CONTROL = "private, no-cache";

/** Theirs, or their company's team's while they're on it. */
function privateRowsOf(userId: string) {
  return { OR: [{ ownerId: userId }, { ownerId: null, ...teamRowsVisibleTo(userId) }] };
}

/**
 * A picture or a speech clip of the learner's. Guest signup moves ownership without moving files
 * out of the guest's folder.
 */
async function ownsMediaAsset({ pathname, userId }: { pathname: string; userId: string }) {
  const picture = await prisma.mediaAsset.findFirst({
    select: { id: true },
    where: { ...privateRowsOf(userId), url: { endsWith: `/${escapeLike(pathname)}` } },
  });

  return picture !== null;
}

/** A chapter's or a standalone map's picture, still in the guest folder it was drawn in. */
async function ownsMovedMindMap({ pathname, userId }: { pathname: string; userId: string }) {
  const url = { endsWith: `/${escapeLike(pathname)}` };
  const picture = [{ imageUrl: url }, { thumbnailUrl: url }];

  const [chapterMap, map] = await Promise.all([
    prisma.chapterMindMap.findFirst({
      select: { id: true },
      where: { OR: picture, chapter: privateRowsOf(userId) },
    }),
    prisma.mindMap.findFirst({ select: { id: true }, where: { OR: picture, ownerId: userId } }),
  ]);

  return chapterMap !== null || map !== null;
}

/** A sent recording opens only while its disputed take is kept. */
async function ownsKeptRecording({ pathname, userId }: { pathname: string; userId: string }) {
  const take = await prisma.spokenTake.findFirst({
    select: { id: true },
    where: {
      ...unexpiredTakesWhere(),
      recordingUrl: { endsWith: `/${escapeLike(pathname)}` },
      userId,
    },
  });

  return take !== null;
}

/**
 * Audio opens only through the row that keeps it, a speech clip or a sent recording, never by its
 * folder: a recording stops opening when its retention ends, even before the sweep deletes it, and
 * opens for the account a guest signed up with, from the guest's folder.
 */
async function canReadFile({ pathname, userId }: { pathname: string; userId: string }) {
  if (isPrivateAudioPath(pathname)) {
    return (await ownsMediaAsset({ pathname, userId })) || ownsKeptRecording({ pathname, userId });
  }

  return (
    isOwnPrivateFile({ pathname, userId }) ||
    (await ownsMediaAsset({ pathname, userId })) ||
    ownsMovedMindMap({ pathname, userId })
  );
}

/** Requires a session; another learner's file returns notFound. Matching ETags return notModified without downloading. */
export async function readOwnFile({
  ifNoneMatch,
  pathname,
}: {
  ifNoneMatch: string | null;
  pathname: string;
}): Promise<OwnFile> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  if (!(await canReadFile({ pathname, userId: session.user.id }))) {
    return { status: "notFound" };
  }

  const result = await get(pathname, {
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

/** `range` is the request's `Range` header, which a media element sends to play a clip. */
export function toOwnFileResponse({
  file,
  range,
}: {
  file: ServedOwnFile;
  range: string | null;
}): Promise<Response> | Response {
  if (file.status === "notModified") {
    return new Response(null, {
      headers: { "Cache-Control": OWN_FILE_CACHE_CONTROL, ETag: file.etag },
      status: 304,
    });
  }

  return mediaResponse({
    contentType: file.contentType,
    headers: {
      "Cache-Control": OWN_FILE_CACHE_CONTROL,
      ETag: file.etag,
      "X-Content-Type-Options": "nosniff",
    },
    range,
    stream: file.stream,
  });
}
