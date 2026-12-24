import "server-only";
import { get } from "@vercel/blob";
import { type Filter, and, likePattern, or, prisma, related } from "@zoonk/db";
import { mediaResponse } from "@zoonk/utils/media-response";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";
import { isOwnPrivateFile, isPrivateAudioPath } from "@zoonk/utils/user-blobs";
import { type LearnerScope, getLearnerScope } from "../learner/_utils/learner-scope";
import { teamRowsVisibleTo } from "../library/_utils/content-organization";
import { opensHere } from "../library/_utils/opens-here";
import { givenTo } from "../library/sources/own-sources";
import { unexpiredTakesWhere } from "../spoken-takes/_utils/kept-recordings";

export type OwnFile =
  | { status: "unauthorized" }
  | { status: "notFound" }
  | { etag: string; status: "notModified" }
  | { contentType: string; etag: string; status: "ready"; stream: ReadableStream<Uint8Array> };

type ServedOwnFile = Extract<OwnFile, { status: "notModified" | "ready" }>;

/** Private files may be cached only by the browser, which must revalidate with the owner's session. */
const OWN_FILE_CACHE_CONTROL = "private, no-cache";

type FileRequest = LearnerScope & { pathname: string };

type PrivateRow = Pick<
  Parameters<Filter<"MediaAsset">>[0],
  "organization" | "organizationId" | "ownerId"
>;

/** Theirs, or their company's team's while they're on it. A company's site opens only its own. */
function privateRowsOf({ organizationId, userId }: LearnerScope) {
  return (row: PrivateRow) =>
    or(
      row.ownerId.eq(userId),
      and(
        ...(organizationId === undefined ? [] : [row.organizationId.eq(organizationId)]),
        row.ownerId.isNull(),
        teamRowsVisibleTo(userId)(row),
      ),
    );
}

const endsWithFile = (pathname: string) => likePattern.endsWith(`/${pathname}`);

/**
 * A picture or a speech clip of the learner's. Guest signup moves ownership without moving files
 * out of the guest's folder.
 */
async function ownsMediaAsset({ pathname, ...learner }: FileRequest) {
  const picture = await prisma.orm.public.MediaAsset.where(privateRowsOf(learner))
    .where((row) => row.url.like(endsWithFile(pathname)))
    .select("id")
    .first();

  return picture !== null;
}

/** On a company's site, only a picture of a lesson or a question that opens there. */
async function isPictureHere({ pathname, ...learner }: FileRequest & { organizationId: string }) {
  const picture = await prisma.orm.public.MediaAsset.where(privateRowsOf(learner))
    .where((row) => row.url.like(endsWithFile(pathname)))
    .select("organizationId")
    .include("items", (items) => items.select("organizationId"))
    .include("stepOptions", (options) =>
      options.select("stepId").include("step", (step) => step.select("lessonId")),
    )
    .include("steps", (steps) => steps.select("lessonId"))
    .first();

  if (!picture) {
    return false;
  }

  if (picture.items.some((item) => item.organizationId === learner.organizationId)) {
    return true;
  }

  const shown = [...picture.steps, ...picture.stepOptions.map(({ step }) => related(step))];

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
  const upload = await prisma.orm.public.Source.where((source, tools) =>
    and(
      source.blobUrl.like(endsWithFile(pathname)),
      source.learnerSources.some((learnerSource) =>
        and(givenTo(organizationId)(learnerSource, tools), learnerSource.userId.eq(userId)),
      ),
      source.ownerId.eq(userId),
    ),
  )
    .select("id")
    .first();

  return upload !== null;
}

/** A chapter's or a standalone map's picture, still in the guest folder it was drawn in. */
async function ownsMovedMindMap({ pathname, ...learner }: FileRequest) {
  const url = endsWithFile(pathname);

  const [chapterMap, map] = await Promise.all([
    prisma.orm.public.ChapterMindMap.where((row) =>
      and(
        or(row.imageUrl.like(url), row.thumbnailUrl.like(url)),
        row.chapter.some(privateRowsOf(learner)),
      ),
    )
      .select("id")
      .first(),
    prisma.orm.public.MindMap.where((row) =>
      and(or(row.imageUrl.like(url), row.thumbnailUrl.like(url)), row.ownerId.eq(learner.userId)),
    )
      .select("id")
      .first(),
  ]);

  return chapterMap !== null || map !== null;
}

/** A sent recording opens only while its disputed take is kept. */
async function ownsKeptRecording({ pathname, userId }: { pathname: string; userId: string }) {
  const take = await prisma.orm.public.SpokenTake.where(unexpiredTakesWhere())
    .where((spokenTake) =>
      and(spokenTake.recordingUrl.like(endsWithFile(pathname)), spokenTake.userId.eq(userId)),
    )
    .select("id")
    .first();

  return take !== null;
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
      : (await isUploadHere(request)) || isPictureHere({ ...request, organizationId });
  }

  if (isPrivateAudioPath(request.pathname)) {
    return (await ownsMediaAsset(request)) || ownsKeptRecording(request);
  }

  return isOwnPrivateFile(request) || (await ownsMediaAsset(request)) || ownsMovedMindMap(request);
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

  if (!learner) {
    return { status: "unauthorized" };
  }

  if (!(await canReadFile({ ...learner, pathname }))) {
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
