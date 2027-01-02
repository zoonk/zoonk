import "server-only";
import { sql } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type OwnFile } from "../../files/read-own-file";
import { readPrivateFile } from "../../files/read-private-file";
import { type SchoolsDb } from "../access/in-schools";
import {
  changeSchool,
  mayChangeSchool,
  runSchoolCapability,
} from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { workInSchool } from "../access/work-in-school";
import { areRecordsHeld } from "../data/hold-records";
import { deleteSchoolFiles } from "../data/school-files";
import { defineSchoolTask, toTaskAnswer } from "../phone/define-school-task";
import { type SaveSheet, listSheetPictures, saveSheet } from "../tests/save-sheet";
import { setStagePhoto } from "../writing/check-stage";
import { addWorkFile } from "./hand-in";
import { handInFor, seeWorkFile } from "./hand-in-for";
import { type ShownWorkFile, getWorkFileName, shownFileSchema } from "./hand-in-task";
import { type Unusable, type Upload, putFile, putFileOnce, readUpload } from "./keep-file";
import { type WorkFileEnding } from "./work-file-names";

type WithFiles = { files: ShownWorkFile[]; workId: string };
type Claimed = { pathname: string; schoolId: string };

/** Takes back the name of a file that didn't stay, and the file, since only the store's answer may be lost. */
async function unclaimFile(
  db: SchoolsDb,
  { pathname, schoolId, workId }: Claimed & { workId: string },
) {
  await db.execute(sql`
    UPDATE works SET file_urls = array_remove(file_urls, ${pathname}) WHERE id = ${workId}::uuid`);

  await deleteSchoolFiles({ paths: [pathname], schoolId });
}

type Taken = WithFiles & {
  claimed: Claimed | null;
  /** What a new photo of a child's page takes the place of, which may be nothing. */
  replaced?: string[];
};

/**
 * Lets go of what a stored file took the place of, and nobody showed their family this one yet. One that was itself
 * taken out or replaced while it was on its way goes too. A file that can't be deleted keeps its name, or nothing
 * would find it again. False when the records were held meanwhile: then what was there stays, and the new one goes.
 * Null when the school itself is gone.
 */
async function settleStored({
  pathname,
  replaced,
  schoolId,
  workId,
}: Claimed & Pick<Taken, "replaced" | "workId">): Promise<boolean | null> {
  const old = replaced ?? [];

  return workInSchool(schoolId, async ({ db }) => {
    const shown = { works: { id: workId } };

    if (old.length > 0 && (await areRecordsHeld(db, { now: new Date(), schoolId, shown }))) {
      await unclaimFile(db, { pathname, schoolId, workId });
      return false;
    }

    const { rows } = await db.execute<{ fileUrls: string[] }>(sql`
      UPDATE works SET file_urls = ARRAY(
        SELECT one.url FROM unnest(file_urls) WITH ORDINALITY AS one (url, place)
        WHERE one.url <> ALL (${sql.param(old)}::text[]) ORDER BY one.place
      )${replaced ? sql`, sent_at = NULL` : sql``}
      WHERE id = ${workId}::uuid RETURNING file_urls AS "fileUrls"`);

    const isGone = !rows[0]?.fileUrls.includes(pathname);

    await deleteSchoolFiles({ paths: isGone ? [...old, pathname] : old, schoolId });
    return true;
  });
}

/** Stores a file where the change that took it says. What was refused is never stored. */
async function storeClaimed(
  answer: SchoolAnswer<Taken>,
  body: Buffer,
): Promise<SchoolAnswer<WithFiles>> {
  if (answer.status !== "ready") {
    return answer;
  }

  const { claimed, files, replaced, workId } = answer.data;

  if (claimed) {
    try {
      await putFile(claimed.pathname, body);
    } catch (error) {
      await workInSchool(claimed.schoolId, ({ db }) => unclaimFile(db, { ...claimed, workId }));
      throw error;
    }

    if ((await settleStored({ ...claimed, replaced, workId })) === false) {
      return { reason: "held", status: "refused" };
    }
  }

  return { ...answer, data: { files, workId } };
}

type Stored = Promise<SchoolAnswer<WithFiles> | Unusable>;

/** One file where a change says, once whoever sends it was let in: nobody else costs us a picture to draw. */
async function storeOne({
  allowed,
  change,
  upload,
}: {
  allowed: SchoolAnswer<unknown>;
  change: (ending: WorkFileEnding) => Promise<SchoolAnswer<Taken>>;
  upload: Upload;
}): Stored {
  if (allowed.status !== "ready") {
    return allowed;
  }

  const kept = await readUpload(upload);
  return kept.status === "ready" ? storeClaimed(await change(kept.ending), kept.body) : kept;
}

export async function storeOwnWorkFile({
  assignmentId,
  upload,
}: {
  assignmentId: string;
  upload: Upload;
}): Stored {
  return storeOne({
    allowed: await mayChangeSchool(addWorkFile, { assignmentId, ending: "webp" }),
    change: (ending) => changeSchool(addWorkFile, { assignmentId, ending }),
    upload,
  });
}

/** The same by a teacher, for a student with no device. */
export async function storeWorkFileFor({
  upload,
  ...given
}: {
  assignmentId: string;
  enrollmentId: string;
  upload: Upload;
}): Stored {
  return storeOne({
    allowed: await mayChangeSchool(handInFor, { ...given, ending: "webp" }),
    change: (ending) => changeSchool(handInFor, { ...given, ending }),
    upload,
  });
}

/** The page a child wrote on, while their teacher checks how they write. */
export async function storeStagePhoto({
  upload,
  ...given
}: {
  classSubjectId: string;
  enrollmentId: string;
  upload: Upload;
}): Stored {
  return storeOne({
    allowed: await mayChangeSchool(setStagePhoto, { ...given, ending: "webp" }),
    change: (ending) => changeSchool(setStagePhoto, { ...given, ending }),
    upload,
  });
}

/**
 * A sheet a phone read, with what the student wrote in its boxes, cut out of the page. The sheet is saved first
 * and names its pictures. A phone that got no answer sends all of it again, and what never arrived is stored
 * then. What did is never written over. A sheet kept for the office keeps its pictures too.
 */
export async function storeSheet({
  key,
  pictures,
  sheet,
}: {
  /** The phone's own, so a sheet sent twice is one, and one sent after its person left waits for the office. */
  key?: string;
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

  const read = { ...sheet, answers };
  const saved = await changeSchool(saveSheet, read, { key });
  const { schoolId } = allowed.data;

  // What waits for the office brings all of its pictures, until somebody says whether it's kept.
  const waiting = saved.status === "held" ? listSheetPictures({ schoolId, sheet: read }) : [];

  const named =
    saved.status === "ready" ? saved.data.pictures : waiting.map(({ pathname }) => pathname);

  await Promise.all(
    named.map(async (pathname) => {
      const body = bodies.get(getWorkFileName(pathname));
      return body && putFileOnce(pathname, body);
    }),
  );

  return saved.status === "ready" ? { ...saved, data: { isNew: saved.data.isNew } } : saved;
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

  return readPrivateFile({ file: pathname, ifNoneMatch });
}

/** A photo's own bytes, for a step that already asked who may see it. */
export async function readStoredPhoto(pathname: string): Promise<Uint8Array | null> {
  const file = await readPrivateFile({ file: pathname, ifNoneMatch: null });

  return file.status === "ready"
    ? new Uint8Array(await new Response(file.stream).arrayBuffer())
    : null;
}

const shownFilesSchema = z.object({ files: z.array(shownFileSchema), workId: uuidSchema() });

/** A photo, a voice or a document of a student's own work, before they hand it in. */
export const sendWorkFile = defineSchoolTask({
  files: "one",
  input: z.strictObject({ assignmentId: uuidSchema() }),
  name: "sendWorkFile",
  output: shownFilesSchema,
  run: async ({ assignmentId }, { files: [upload] }) =>
    upload
      ? toTaskAnswer(await storeOwnWorkFile({ assignmentId, upload }))
      : { status: "notFound" },
});

/** One sheet of a test a phone read. Each file is named by the question whose box it was cut from. */
export const sendTestSheet = defineSchoolTask({
  files: "many",
  input: saveSheet.input,
  isLate: true,
  name: "sendTestSheet",
  output: z.object({ isNew: z.boolean() }),
  run: async (sheet, { files, key }) =>
    toTaskAnswer(
      await storeSheet({ key, pictures: new Map(files.map((file) => [file.name, file])), sheet }),
    ),
});
