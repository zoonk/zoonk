import "server-only";
import { sql } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type z } from "zod";
import { toPrivateFileResponse } from "../../files/private-file-response";
import { readPrivateFile } from "../../files/read-private-file";
import {
  changeSchool,
  mayChangeSchool,
  runSchoolCapability,
} from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { workInSchool } from "../access/work-in-school";
import { deleteSchoolFiles } from "../data/school-files";
import { defineSchoolTask, toTaskAnswer } from "../phone/define-school-task";
import { type Unusable, type Upload, putFileOnce, readUpload } from "../work/keep-file";
import { type BoardPhotos, addBoardPhoto, removeBoardPhoto, seeBoardPhoto } from "./board-photos";

/** Stores a photo where the change that took it says. What was refused is never stored. */
export async function storeBoardPhoto({
  place,
  upload,
}: {
  place: z.output<typeof addBoardPhoto.input>;
  upload: Upload;
}): Promise<SchoolAnswer<BoardPhotos> | Unusable> {
  // Whoever has no way in costs us no picture to draw.
  const allowed = await mayChangeSchool(addBoardPhoto, place);

  if (allowed.status !== "ready") {
    return allowed;
  }

  const kept = await readUpload(upload);

  if (kept.status !== "ready") {
    return kept;
  }

  if (kept.ending !== "webp") {
    return { status: "unreadable" };
  }

  const answer = await changeSchool(addBoardPhoto, place);

  if (answer.status !== "ready") {
    return answer;
  }

  const {
    claimed: { pathname, schoolId },
    ...data
  } = answer.data;

  try {
    await putFileOnce(pathname, kept.body);
  } catch (error) {
    // Only the store's answer may be lost, so the photo goes with its name.
    await workInSchool(schoolId, async ({ db }) => {
      await db.execute(sql`
        UPDATE class_sessions SET photo_urls = array_remove(photo_urls, ${pathname})
        WHERE id = ${data.sessionId}::uuid`);

      await deleteSchoolFiles({ paths: [pathname], schoolId });
    });

    throw error;
  }

  // One that somebody took out while it was on its way isn't left behind.
  await workInSchool(schoolId, async ({ db }) => {
    const { rows } = await db.execute<{ isNamed: boolean }>(sql`
      SELECT ${pathname} = ANY (photo_urls) AS "isNamed" FROM class_sessions
      WHERE id = ${data.sessionId}::uuid FOR UPDATE`);

    await deleteSchoolFiles({ paths: rows[0]?.isNamed ? [] : [pathname], schoolId });
  });

  return { data, status: "ready" };
}

/** One photo, or null. Every opening asks who may see it now, and nobody else may keep a copy. */
export async function openBoardPhoto({
  headers,
  name,
  sessionId,
}: {
  headers: Headers;
  name: string;
  sessionId: string;
}): Promise<Response | null> {
  if (!isUuid(sessionId)) {
    return null;
  }

  const found = await runSchoolCapability({ capability: seeBoardPhoto, sent: { name, sessionId } });

  const pathname =
    found.status === "ready" ? seeBoardPhoto.output.parse(found.data).pathname : null;

  if (!pathname) {
    return null;
  }

  const file = await readPrivateFile({ file: pathname, ifNoneMatch: headers.get("if-none-match") });

  return file.status === "notFound"
    ? null
    : toPrivateFileResponse({ file, range: headers.get("range") });
}

/** What was on the board, from the phone of whoever taught it. */
export const sendBoardPhoto = defineSchoolTask({
  files: "one",
  input: addBoardPhoto.input,
  name: "sendBoardPhoto",
  output: removeBoardPhoto.output,
  run: async (place, { files: [upload] }) =>
    upload ? toTaskAnswer(await storeBoardPhoto({ place, upload })) : { status: "notFound" },
});
