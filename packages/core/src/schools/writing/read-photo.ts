import "server-only";
import { readHandwriting } from "@zoonk/ai/tasks/schools/read-handwriting";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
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

/** A page of theirs that may become text: one photo of a try that's still open. */
export const seePhotoToRead = defineSchoolRead({
  area: "learning",
  audiences: ["student"],
  input: z.strictObject({ name: z.string(), workId: uuidSchema() }),
  name: "seePhotoToRead",
  notOnPhone: "step",
  output: z
    .object({ language: z.string(), pathname: z.string(), schoolId: uuidSchema() })
    .nullable(),
  run: async ({ db, school }, { name, workId }) => {
    const work = await db.work.findUniqueOrThrow({ where: { id: workId } });

    const { content, kind } = await db.assignment.findUniqueOrThrow({
      where: { id: work.assignmentId },
    });

    const pathname = work.fileUrls.find((one) => getWorkFileName(one) === name);

    if (kind !== "writing" || work.state !== "started" || !pathname) {
      return null;
    }

    const { language } = readAssignmentContent({ content, kind });

    return getWorkFileKind(name) === "photo" ? { language, pathname, schoolId: school.id } : null;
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

    const tries = await db.work.findMany({
      select: { place: true },
      where: { assignmentId, enrollmentId },
    });

    const place = addPhotoRead({ name, tries, work: held.work });

    if (place) {
      await db.work.update({ data: { place }, where: { id: workId } });
    }

    return place !== null;
  });

  return isFirst ?? false;
}

/**
 * The words on a photo of a student's page, for them to correct. Null when the school, the place, the family or
 * the picture says no: the photo is handed in as it is, and their teacher reads that. The picture goes as it
 * was taken, so a name written on the page goes with it, to a provider that keeps nothing.
 */
export async function readPhoto({
  name,
  workId,
}: {
  name: string;
  workId: string;
}): Promise<string | null> {
  const seen = await runSchoolCapability({ capability: seePhotoToRead, sent: { name, workId } });
  const photo = seen.status === "ready" ? seePhotoToRead.output.parse(seen.data) : null;

  if (!photo) {
    return null;
  }

  const { language, pathname, schoolId } = photo;

  const read = await askAboutStudent({
    ask: async () => {
      const image = (await claimPhoto({ name, schoolId, workId }))
        ? await readStoredPhoto(pathname)
        : null;

      return (
        image &&
        readHandwriting({
          analytics: { contentScope: "personal" },
          image: { data: image, mediaType: "image/webp" },
          language,
        })
      );
    },
    tool: "handwriting",
    workId,
  });

  return read?.data.text.trim() || null;
}

export const readPhotoText = defineSchoolTask({
  input: seePhotoToRead.input,
  name: "readPhotoText",
  /** Null when the photo is handed in as it is. */
  output: z.object({ text: z.string().nullable() }),
  run: async (asked) => ({ data: { text: await readPhoto(asked) }, status: "ready" }),
});
