import "server-only";
import { type OwnFile } from "../../files/read-own-file";
import { servePrivateFile } from "../../files/serve-private-file";
import {
  changeSchool,
  mayChangeSchool,
  runSchoolCapability,
} from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { workInSchool } from "../access/work-in-school";
import { type SaveSheet, saveSheet } from "../tests/save-sheet";
import { addWorkFile } from "./hand-in";
import { handInFor, seeWorkFile } from "./hand-in-for";
import { type ShownWorkFile, getWorkFileName } from "./hand-in-task";
import { type Unusable, type Upload, putFile, putFileOnce, readUpload } from "./keep-file";

type WithFiles = { files: ShownWorkFile[]; workId: string };
type Claimed = { pathname: string; schoolId: string };

/** Takes back the name of a file that never got stored. */
async function unclaimFile({ pathname, schoolId, workId }: Claimed & { workId: string }) {
  await workInSchool(
    schoolId,
    ({ db }) => db.$executeRaw`
      UPDATE works SET file_urls = array_remove(file_urls, ${pathname}) WHERE id = ${workId}::uuid`,
  );
}

/** Stores a file where the change that took it says. What was refused is never stored. */
async function storeClaimed(
  answer: SchoolAnswer<WithFiles & { claimed: Claimed | null }>,
  body: Buffer,
): Promise<SchoolAnswer<WithFiles>> {
  if (answer.status !== "ready") {
    return answer;
  }

  const { claimed, files, workId } = answer.data;

  if (claimed) {
    try {
      await putFile(claimed.pathname, body);
    } catch (error) {
      await unclaimFile({ ...claimed, workId });
      throw error;
    }
  }

  return { ...answer, data: { files, workId } };
}

export async function storeOwnWorkFile({
  assignmentId,
  upload,
}: {
  assignmentId: string;
  upload: Upload;
}): Promise<SchoolAnswer<WithFiles> | Unusable> {
  // Whoever has no way in costs us no picture to draw.
  const allowed = await mayChangeSchool(addWorkFile, { assignmentId, ending: "webp" });

  if (allowed.status !== "ready") {
    return allowed;
  }

  const kept = await readUpload(upload);

  return kept.status === "ready"
    ? storeClaimed(
        await changeSchool(addWorkFile, { assignmentId, ending: kept.ending }),
        kept.body,
      )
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
  const allowed = await mayChangeSchool(handInFor, { ...given, ending: "webp" });

  if (allowed.status !== "ready") {
    return allowed;
  }

  const kept = await readUpload(upload);

  return kept.status === "ready"
    ? storeClaimed(await changeSchool(handInFor, { ...given, ending: kept.ending }), kept.body)
    : kept;
}

/**
 * A sheet a phone read, with what the student wrote in its boxes, cut out of the page. The sheet is saved first
 * and names its pictures. A phone that got no answer sends all of it again, and what never arrived is stored
 * then. What did is never written over.
 */
export async function storeSheet({
  pictures,
  sheet,
}: {
  /** By question. */
  pictures: ReadonlyMap<string, Upload>;
  sheet: SaveSheet;
}): Promise<SchoolAnswer<{ isNew: boolean }> | Unusable> {
  const allowed = await mayChangeSchool(saveSheet, sheet);

  if (allowed.status !== "ready") {
    return allowed;
  }

  const drawn = await Promise.all(
    sheet.answers.map(async ({ id, questionId }) => {
      const upload = pictures.get(questionId);
      return { id, kept: upload ? await readUpload(upload) : null };
    }),
  );

  const bodies = new Map<string, Buffer>();

  for (const { id, kept } of drawn) {
    if (kept && (kept.status !== "ready" || kept.ending !== "webp")) {
      return kept.status === "tooBig" ? kept : { status: "unreadable" };
    }

    if (kept) {
      bodies.set(`${id}.webp`, kept.body);
    }
  }

  const answers = sheet.answers.map((answer) => ({
    ...answer,
    picture: bodies.has(`${answer.id}.webp`),
  }));

  const saved = await changeSchool(saveSheet, { ...sheet, answers });

  if (saved.status !== "ready") {
    return saved;
  }

  await Promise.all(
    saved.data.pictures.map(async (pathname) => {
      const body = bodies.get(getWorkFileName(pathname));
      return body && putFileOnce(pathname, body);
    }),
  );

  return { ...saved, data: { isNew: saved.data.isNew } };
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
