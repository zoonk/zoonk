import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import {
  checkFile,
  getWorkFileName,
  holdOpenHandIn,
  readHandInTask,
  shownFileSchema,
  storedFileSchema,
  toShownFiles,
} from "./hand-in-task";
import { holdWork } from "./hold-work";
import { MOST_FILES } from "./work-file-names";

const inAssignment = z.strictObject({ assignmentId: uuidSchema() });

/**
 * A teacher hands in for a student with no device: a photo of the page, or just that it's here on paper.
 * Another photo joins the same try.
 */
export const handInFor = defineSchoolChange({
  alsoChanges: ["learning"],
  area: "work",
  input: inAssignment.extend({ enrollmentId: uuidSchema(), file: storedFileSchema.nullable() }),
  name: "handInFor",
  output: z.object({ files: z.array(shownFileSchema), workId: uuidSchema() }),
  run: async ({ db, now, target }, { assignmentId, enrollmentId, file }) => {
    const enrollment = await db.enrollment.findUnique({ where: { id: enrollmentId } });
    const task = await readHandInTask(db, assignmentId);
    const pathname = file && checkFile({ assignmentId, file });

    const { enrollmentIds } = await db.assignment.findUniqueOrThrow({
      where: { id: assignmentId },
    });

    const isForThem = enrollmentIds.length === 0 || enrollmentIds.includes(enrollmentId);

    if (!enrollment || !task || !isForThem || enrollment.classId !== target.classId) {
      return refuse("notTheirs");
    }

    const { classId, personId } = enrollment;
    const student = { classId, id: enrollmentId, personId };
    const tries = await db.work.findMany({ where: { assignmentId, enrollmentId } });
    const waiting = tries.find(({ state }) => state === "handedIn");

    const held = waiting && (await holdWork(db, waiting.id));
    const work = held?.work ?? (await holdOpenHandIn({ assignmentId, db, now, student }));

    if (work.fileUrls.length >= MOST_FILES) {
      return refuse("tooMany");
    }

    const { fileUrls } = await db.work.update({
      data: {
        fileUrls: [...work.fileUrls, ...(pathname ? [pathname] : [])],
        finishedAt: now,
        state: "handedIn",
      },
      where: { id: work.id },
    });

    return {
      after: { enrollmentId, files: fileUrls.length, state: "handedIn" },
      before: { enrollmentId, files: work.fileUrls.length, state: work.state },
      output: { files: toShownFiles({ fileUrls }), workId: work.id },
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

/** Where one of its files is kept, for whoever may read this student's work. */
export const seeWorkFile = defineSchoolRead({
  area: "work",
  audiences: ["staff", "student"],
  input: z.strictObject({ name: z.string(), workId: uuidSchema() }),
  name: "seeWorkFile",
  output: z.object({ pathname: z.string().nullable() }),
  run: async ({ db }, { name, workId }) => {
    const { fileUrls } = await db.work.findUniqueOrThrow({ where: { id: workId } });
    return { pathname: fileUrls.find((one) => getWorkFileName(one) === name) ?? null };
  },
  target: ({ workId }) => ({ work: workId }),
});

/** Whose folder a file for this work goes in. */
export const seeWorkFolder = defineSchoolRead({
  area: "work",
  audiences: ["staff", "student"],
  input: inAssignment,
  name: "seeWorkFolder",
  output: z.object({ folder: z.string() }),
  run: async ({ school }, { assignmentId }) => ({
    folder: `schools/${school.id}/work/${assignmentId}`,
  }),
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
