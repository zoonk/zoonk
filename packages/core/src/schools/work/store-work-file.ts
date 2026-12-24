import "server-only";
import { randomUUID } from "node:crypto";
import { put } from "@vercel/blob";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";
import { type z } from "zod";
import { type OwnFile } from "../../files/read-own-file";
import { servePrivateFile } from "../../files/serve-private-file";
import { optimizeImage } from "../../images/optimize-image";
import {
  changeSchool,
  mayChangeSchool,
  runSchoolCapability,
} from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { rereadSheet } from "../tests/save-sheet";
import { addWorkFile } from "./hand-in";
import { handInFor, seeWorkFile, seeWorkFolder } from "./hand-in-for";
import { signWorkFile } from "./hand-in-task";
import { MAX_WORK_FILE_BYTES, getWorkFileType, pickEnding } from "./work-file-names";

/** Small handwriting stays readable. */
const PHOTO_EDGE = 2400;
const MAX_PIXELS = 50_000_000;

type Upload = { bytes: Uint8Array; name: string; type: string };
type Unusable = { status: "tooBig" | "unreadable" };

/** A photo is drawn again, which drops where and when it was taken. */
async function toKept({
  bytes,
  name,
  type,
}: Upload): Promise<Unusable | { body: Buffer; ending: string; status: "ready" }> {
  if (bytes.byteLength > MAX_WORK_FILE_BYTES) {
    return { status: "tooBig" };
  }

  if (type.startsWith("image/")) {
    const { data } = await optimizeImage({
      image: bytes,
      limitInputPixels: MAX_PIXELS,
      maxEdge: PHOTO_EDGE,
    });

    return data ? { body: data, ending: "webp", status: "ready" } : { status: "unreadable" };
  }

  const ending = bytes.byteLength > 0 ? pickEnding({ name, type }) : null;
  return ending ? { body: Buffer.from(bytes), ending, status: "ready" } : { status: "unreadable" };
}

/** Under the school's own folder and the work's, and private: only `readWorkFile` opens it. */
async function keepFile({
  assignmentId,
  upload,
}: {
  assignmentId: string;
  upload: Upload;
}): Promise<Unusable | { file: { pathname: string; proof: string }; status: "kept" }> {
  const [home, kept] = await Promise.all([
    runSchoolCapability({ capability: seeWorkFolder, sent: { assignmentId } }),
    toKept(upload),
  ]);

  if (kept.status !== "ready") {
    return kept;
  }

  if (home.status !== "ready") {
    return { status: "unreadable" };
  }

  const { folder } = seeWorkFolder.output.parse(home.data);
  const pathname = `${folder}/${randomUUID()}.${kept.ending}`;

  await put(pathname, kept.body, {
    access: "private",
    addRandomSuffix: false,
    contentType: getWorkFileType(pathname) ?? undefined,
    ...getPrivateBlobStore(),
  });

  return { file: { pathname, proof: signWorkFile({ assignmentId, pathname }) }, status: "kept" };
}

type WithFiles = z.output<typeof addWorkFile.output>;

/** Nothing is stored for someone who couldn't hand it in. */
export async function storeOwnWorkFile({
  assignmentId,
  upload,
}: {
  assignmentId: string;
  upload: Upload;
}): Promise<SchoolAnswer<WithFiles> | Unusable> {
  const allowed = await mayChangeSchool(addWorkFile, { assignmentId, file: null });

  if (allowed.status !== "ready") {
    return allowed;
  }

  const kept = await keepFile({ assignmentId, upload });

  return kept.status === "kept"
    ? changeSchool(addWorkFile, { assignmentId, file: kept.file })
    : kept;
}

/** The same by a teacher, for a student with no device. */
export async function storeWorkFileFor({
  assignmentId,
  enrollmentId,
  upload,
}: {
  assignmentId: string;
  enrollmentId: string;
  upload: Upload;
}): Promise<SchoolAnswer<WithFiles> | Unusable> {
  const given = { assignmentId, enrollmentId };
  const allowed = await mayChangeSchool(handInFor, { ...given, file: null });

  if (allowed.status !== "ready") {
    return allowed;
  }

  const kept = await keepFile({ assignmentId, upload });
  return kept.status === "kept" ? changeSchool(handInFor, { ...given, file: kept.file }) : kept;
}

/** What a student wrote in one box of a paper test, cut out of the page. The test's answer names it afterwards. */
export async function storeSheetPicture({
  assignmentId,
  enrollmentId,
  upload,
}: {
  assignmentId: string;
  enrollmentId: string;
  upload: Upload;
}): Promise<SchoolAnswer<{ file: { pathname: string; proof: string } }> | Unusable> {
  const allowed = await mayChangeSchool(rereadSheet, {
    assignmentId,
    choice: null,
    enrollmentId,
    questionId: assignmentId,
  });

  if (allowed.status !== "ready") {
    return allowed;
  }

  const kept = await keepFile({ assignmentId, upload });
  return kept.status === "kept" ? { data: { file: kept.file }, status: "ready" } : kept;
}

/** The file itself, for whoever may read this student's work now. */
export async function readWorkFile({
  ifNoneMatch,
  name,
  workId,
}: {
  ifNoneMatch: string | null;
  name: string;
  workId: string;
}): Promise<OwnFile> {
  const found = await runSchoolCapability({ capability: seeWorkFile, sent: { name, workId } });

  if (found.status === "signedOut") {
    return { status: "unauthorized" };
  }

  const pathname = found.status === "ready" ? seeWorkFile.output.parse(found.data).pathname : null;

  if (!pathname) {
    return { status: "notFound" };
  }

  return servePrivateFile({ ifNoneMatch, pathname });
}

/** A photo's own bytes, for a step that already asked who may see it. */
export async function readStoredPhoto(pathname: string): Promise<Uint8Array | null> {
  const file = await servePrivateFile({ ifNoneMatch: null, pathname });

  return file.status === "ready"
    ? new Uint8Array(await new Response(file.stream).arrayBuffer())
    : null;
}
