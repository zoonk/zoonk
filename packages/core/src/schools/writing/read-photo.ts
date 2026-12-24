import "server-only";
import { readHandwriting } from "@zoonk/ai/tasks/schools/read-handwriting";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { runSchoolCapability } from "../access/run-school-capability";
import { askForTeacher } from "../ai/ask-about-student";
import { readAssignmentContent } from "../work/assignment-content";
import { getWorkFileName } from "../work/hand-in-task";
import { readStoredPhoto } from "../work/store-work-file";
import { getWorkFileKind } from "../work/work-file-names";

/** A page of theirs that may become text: one photo of a try that's still open. */
export const seePhotoToRead = defineSchoolRead({
  area: "learning",
  audiences: ["student"],
  input: z.strictObject({ name: z.string(), workId: uuidSchema() }),
  name: "seePhotoToRead",
  output: z
    .object({
      enrollmentId: uuidSchema(),
      language: z.string(),
      pathname: z.string(),
      schoolId: uuidSchema(),
    })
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

    return getWorkFileKind(name) === "photo"
      ? { enrollmentId: work.enrollmentId, language, pathname, schoolId: school.id }
      : null;
  },
  target: ({ workId }) => ({ work: workId }),
});

/**
 * The words on a photo of a student's page, for them to correct. Null when the school, the family or the
 * picture says no: the photo is handed in as it is, and their teacher reads that.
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

  const { enrollmentId, language, pathname, schoolId } = photo;

  const { data, error } = await safeAsync(() =>
    askForTeacher({
      ask: async () => {
        const image = await readStoredPhoto(pathname);

        return (
          image &&
          readHandwriting({
            analytics: { contentScope: "personal" },
            image: { data: image, mediaType: "image/webp" },
            language,
          })
        );
      },
      enrollmentId,
      schoolId,
      tool: "handwriting",
    }),
  );

  if (error) {
    reportFailure("A photo of a student's page wasn't turned into text", {
      error: withoutPayload(error),
    });
  }

  return data?.data.text.trim() || null;
}
