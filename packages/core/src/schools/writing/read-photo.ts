import "server-only";
import { readHandwriting } from "@zoonk/ai/tasks/schools/read-handwriting";
import { eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { takeTry } from "../access/daily-tries";
import { defineSchoolRead } from "../access/define-school-capability";
import { runSchoolCapability } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { askAboutStudent } from "../ai/ask-about-student";
import { defineSchoolTask } from "../phone/define-school-task";
import { readAssignmentContent } from "../work/assignment-content";
import { getWorkFileName } from "../work/hand-in-task";
import { holdWork } from "../work/hold-work";
import { readStoredPhoto } from "../work/store-work-file";
import { getWorkFileKind } from "../work/work-file-names";
import { addPhotoRead } from "./text-place";

/** For one student in 24 hours: a day of homework and a few blurred ones. Past it, a page is typed or handed in. */
const MOST_A_DAY = 12;

/** A page of theirs that may become text: one photo of a try that's still open. */
export const seePhotoToRead = defineSchoolRead({
  area: "learning",
  audiences: ["student"],
  input: z.strictObject({ name: z.string(), workId: uuidSchema() }),
  name: "seePhotoToRead",
  needsLessons: true,
  output: z
    .object({
      language: z.string(),
      pathname: z.string(),
      personId: uuidSchema(),
      schoolId: uuidSchema(),
    })
    .nullable(),
  run: async ({ db, school }, { name, workId }) => {
    const work = foundRow(await db.query.works.findFirst({ where: { id: workId } }));

    const { content, givenById, kind } = foundRow(
      await db.query.assignments.findFirst({ where: { id: work.assignmentId } }),
    );

    const pathname = work.fileUrls.find((one) => getWorkFileName(one) === name);

    if (kind !== "writing" || !givenById || work.state !== "started" || !pathname) {
      return null;
    }

    const { language } = readAssignmentContent({ content, kind });

    return getWorkFileKind(name) === "photo"
      ? { language, pathname, personId: work.personId, schoolId: school.id }
      : null;
  },
  target: ({ workId }) => ({ work: workId }),
});

/** Takes the one reading a photo gets, before anyone is asked for it. A new photo is another one. */
async function claimPhoto({
  name,
  schoolId,
  workId,
}: {
  name: string;
  schoolId: string;
  workId: string;
}): Promise<boolean> {
  const isFirst = await workInSchool(schoolId, async ({ db }) => {
    const held = await holdWork(db, workId);

    if (held?.work.state !== "started") {
      return false;
    }

    const { assignmentId, enrollmentId } = held.work;

    const tries = await db.query.works.findMany({
      columns: { place: true },
      where: { assignmentId, enrollmentId },
    });

    const place = addPhotoRead({ name, tries, work: held.work });

    if (place) {
      foundRow(
        await db
          .update(tables.works)
          .set({ place })
          .where(eq(tables.works.id, workId))
          .returning({ id: tables.works.id }),
      );
    }

    return place !== null;
  });

  return isFirst ?? false;
}

export type PhotoWords =
  /** Nobody read it, or there was nothing to read: the photo is handed in as it is. */
  { status: "none" } | { status: "enoughForToday" } | { status: "read"; text: string };

/**
 * The words on a photo of a student's page, for them to correct. None when the school, the place, the family or
 * the picture says no: the photo is handed in as it is, and their teacher reads that. The picture goes as it
 * was taken, so a name written on the page goes with it, to a provider that keeps nothing.
 */
export async function readPhoto({
  name,
  workId,
}: {
  name: string;
  workId: string;
}): Promise<PhotoWords> {
  const seen = await runSchoolCapability({ capability: seePhotoToRead, sent: { name, workId } });
  const photo = seen.status === "ready" ? seePhotoToRead.output.parse(seen.data) : null;

  if (!photo) {
    return { status: "none" };
  }

  const { language, pathname, personId, schoolId } = photo;

  const read = await askAboutStudent({
    ask: async (): Promise<PhotoWords> => {
      if (!(await claimPhoto({ name, schoolId, workId }))) {
        return { status: "none" };
      }

      if (!(await takeTry({ key: `school-photo:${personId}`, limit: MOST_A_DAY }))) {
        return { status: "enoughForToday" };
      }

      const image = await readStoredPhoto(pathname);

      const said =
        image &&
        (await readHandwriting({
          analytics: { contentScope: "personal" },
          image: { data: image, mediaType: "image/webp" },
          language,
        }));

      const text = said?.data.text.trim();
      return text ? { status: "read", text } : { status: "none" };
    },
    tool: "handwriting",
    workId,
  });

  return read ?? { status: "none" };
}

export const readPhotoText = defineSchoolTask({
  input: seePhotoToRead.input,
  name: "readPhotoText",
  /** Null when the photo is handed in as it is. */
  output: z.object({ text: z.string().nullable() }),
  run: async (asked) => {
    const read = await readPhoto(asked);

    return read.status === "enoughForToday"
      ? { status: "tooMany" }
      : { data: { text: read.status === "read" ? read.text : null }, status: "ready" };
  },
});
