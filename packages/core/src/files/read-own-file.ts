import "server-only";
import { type Filter, db } from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { mediaResponse } from "@zoonk/utils/media-response";
import { isOwnPrivateFile, isPrivateAudioPath } from "@zoonk/utils/user-blobs";
import { getBrandActor } from "../brands/_utils/brand-actor";
import { type LearnerScope, getLearnerScope } from "../learner/_utils/learner-scope";
import { teamRowsVisibleTo } from "../library/_utils/content-organization";
import { opensHere } from "../library/_utils/opens-here";
import { givenTo } from "../library/sources/own-sources";
import { unexpiredTakesWhere } from "../spoken-takes/_utils/kept-recordings";
import { type PrivateFile, readPrivateFile } from "./read-private-file";

export type OwnFile = PrivateFile | { status: "unauthorized" };

type ServedOwnFile = Extract<PrivateFile, { status: "notModified" | "ready" }>;

/** Private files may be cached only by the browser, which must revalidate with the owner's session. */
const OWN_FILE_CACHE_CONTROL = "private, no-cache";

type FileRequest = LearnerScope & { pathname: string };

/** Theirs, or their company's team's while they're on it. A company's site opens only its own. */
function privateRowsOf({ organizationId, userId }: LearnerScope) {
  return {
    OR: [
      { ownerId: userId },
      {
        ...(organizationId && { organizationId }),
        ownerId: { isNull: true },
        ...teamRowsVisibleTo(userId),
      },
    ],
  } satisfies Filter<"mediaAssets">;
}

/** A picture's file, or the one where it moves. */
function isAt(pathname: string) {
  const url = { like: `%/${escapeLike(pathname)}` };
  return { OR: [{ clipUrl: url }, { url }] };
}

/** A picture their company's team sent for a lesson, which nobody else sees before it's live. */
async function isTeamAttachment({ organizationId, pathname, userId }: FileRequest) {
  const attachment = await db.query.brandAttachments.findFirst({
    columns: { id: true },
    where: {
      ...isAt(pathname),
      ...(organizationId && { organizationId }),
      organization: { members: { userId } },
    },
  });

  return Boolean(attachment);
}

/**
 * A dashboard opens before its people join the company as learners, so whoever works there is known
 * by their place on the team.
 */
async function isOpenToTeam(pathname: string): Promise<boolean> {
  const actor = await getBrandActor({ role: "member" });
  return actor.status === "ready" && isTeamAttachment({ ...actor, pathname });
}

/**
 * A picture or a speech clip of the learner's. Guest signup moves ownership without moving files
 * out of the guest's folder.
 */
async function ownsMediaAsset({ pathname, ...learner }: FileRequest) {
  const picture = await db.query.mediaAssets.findFirst({
    columns: { id: true },
    where: { AND: [privateRowsOf(learner), isAt(pathname)] },
  });

  return Boolean(picture);
}

function findChapterMap({ pathname, ...learner }: FileRequest) {
  const url = { like: `%/${escapeLike(pathname)}` };

  return db.query.chapterMindMaps.findFirst({
    columns: { chapterId: true },
    where: { OR: [{ imageUrl: url }, { thumbnailUrl: url }], chapter: privateRowsOf(learner) },
  });
}

/** On a company's site, only the map of a chapter that opens there. */
async function isMindMapHere({ pathname, ...learner }: FileRequest) {
  const map = await findChapterMap({ pathname, ...learner });
  return map !== undefined && opensHere(learner, { id: map.chapterId, kind: "chapter" });
}

/** On a company's site, only a picture of a lesson or a question that opens there. */
async function isPictureHere({ pathname, ...learner }: FileRequest & { organizationId: string }) {
  const picture = await db.query.mediaAssets.findFirst({
    columns: { organizationId: true },
    where: { AND: [privateRowsOf(learner), isAt(pathname)] },
    with: {
      items: { columns: { organizationId: true } },
      stepOptions: { columns: {}, with: { step: { columns: { lessonId: true } } } },
      steps: { columns: { lessonId: true } },
    },
  });

  if (!picture) {
    return false;
  }

  if (picture.items.some((item) => item.organizationId === learner.organizationId)) {
    return true;
  }

  const shown = [...picture.steps, ...picture.stepOptions.map(({ step }) => step)];

  // Its team just added it, and the lesson that will show it isn't published yet.
  if (shown.length === 0 && picture.organizationId === learner.organizationId) {
    return true;
  }

  const opens = await Promise.all(
    [...new Set(shown.map(({ lessonId }) => lessonId))].map((id) =>
      opensHere(learner, { id, kind: "lesson" }),
    ),
  );

  return opens.includes(true);
}

/** A file they gave this company's page. */
async function isUploadHere({ organizationId, pathname, userId }: FileRequest) {
  const upload = await db.query.sources.findFirst({
    columns: { id: true },
    where: {
      blobUrl: { like: `%/${escapeLike(pathname)}` },
      learnerSources: { ...givenTo(organizationId), userId },
      ownerId: userId,
    },
  });

  return Boolean(upload);
}

/** A chapter's or a standalone map's picture, still in the guest folder it was drawn in. */
async function ownsMovedMindMap({ pathname, ...learner }: FileRequest) {
  const url = { like: `%/${escapeLike(pathname)}` };

  const [chapterMap, map] = await Promise.all([
    findChapterMap({ pathname, ...learner }),
    db.query.mindMaps.findFirst({
      columns: { id: true },
      where: { OR: [{ imageUrl: url }, { thumbnailUrl: url }], ownerId: learner.userId },
    }),
  ]);

  return Boolean(chapterMap ?? map);
}

/** A sent recording opens only while its disputed take is kept. */
async function ownsKeptRecording({ pathname, userId }: { pathname: string; userId: string }) {
  const take = await db.query.spokenTakes.findFirst({
    columns: { id: true },
    where: {
      ...unexpiredTakesWhere(),
      recordingUrl: { like: `%/${escapeLike(pathname)}` },
      userId,
    },
  });

  return Boolean(take);
}

/**
 * Audio opens only through the row that keeps it, a speech clip or a sent recording, never by its
 * folder: a recording stops opening when its retention ends, even before the sweep deletes it, and
 * opens for the account a guest signed up with, from the guest's folder.
 */
async function canReadFile(request: FileRequest) {
  const { organizationId } = request;

  // The rest of their folders was made on zoonk.com or with another company.
  if (organizationId) {
    return isPrivateAudioPath(request.pathname)
      ? ownsMediaAsset(request)
      : (await isUploadHere(request)) ||
          (await isPictureHere({ ...request, organizationId })) ||
          (await isTeamAttachment(request)) ||
          isMindMapHere(request);
  }

  if (isPrivateAudioPath(request.pathname)) {
    return (await ownsMediaAsset(request)) || ownsKeptRecording(request);
  }

  return (
    isOwnPrivateFile(request) ||
    (await ownsMediaAsset(request)) ||
    (await isTeamAttachment(request)) ||
    ownsMovedMindMap(request)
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
  const learner = await getLearnerScope();
  const canRead = learner ? await canReadFile({ ...learner, pathname }) : false;

  if (!canRead && !(await isOpenToTeam(pathname))) {
    return { status: learner ? "notFound" : "unauthorized" };
  }

  return readPrivateFile({ file: pathname, ifNoneMatch });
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
