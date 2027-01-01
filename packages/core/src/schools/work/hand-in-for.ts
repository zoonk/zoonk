import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { oweTallies } from "../results/owe-tallies";
import { EARLY_CHECK } from "../writing/early-writing";
import {
  claimFile,
  claimedFileSchema,
  getWorkFileName,
  holdOpenHandIn,
  readHandInTask,
  shownFileSchema,
  toShownFiles,
} from "./hand-in-task";
import { holdWork } from "./hold-work";
import { findGivenStudent } from "./student-in-class";
import { WORK_FILE_ENDINGS } from "./work-file-names";

const inAssignment = z.strictObject({ assignmentId: uuidSchema() });

/**
 * A teacher hands in for a student with no device: a photo of the page, or just that it's here on paper.
 * Another photo joins the same try.
 */
export const handInFor = defineSchoolChange({
  alsoChanges: ["learning"],
  area: "work",
  /** `ending` for a photo `storeWorkFileFor` is about to store. Null when there's only the paper. */
  input: inAssignment.extend({
    ending: z.enum(WORK_FILE_ENDINGS).nullable(),
    enrollmentId: uuidSchema(),
  }),
  name: "handInFor",
  needsLessons: true,
  output: z.object({
    claimed: claimedFileSchema.nullable(),
    files: z.array(shownFileSchema),
    workId: uuidSchema(),
  }),
  run: async ({ db, now, school, target }, { assignmentId, ending, enrollmentId }) => {
    const { classId } = target;
    const given = await findGivenStudent({ assignmentId, classId, db, enrollmentId });
    const task = await readHandInTask(db, assignmentId);

    if (!given || !task) {
      return refuse("notTheirs");
    }

    const { student } = given;
    const tries = await db.query.works.findMany({ where: { assignmentId, enrollmentId } });
    const waiting = tries.find(({ state }) => state === "handedIn");

    const held = waiting && (await holdWork(db, waiting.id));
    const work = held?.work ?? (await holdOpenHandIn({ assignmentId, db, now, student }));

    // A page on paper is a photo, whatever a student with a device was asked to hand in.
    const accepts = [...task.accepts, "photo" as const];
    const claimed = ending && claimFile({ accepts, ending, schoolId: school.id, work });

    const { fileUrls } = foundRow(
      await db
        .update(tables.works)
        .set({
          fileUrls: [...work.fileUrls, ...(claimed ? [claimed.pathname] : [])],
          finishedAt: now,
          state: "handedIn",
        })
        .where(eq(tables.works.id, work.id))
        .returning(),
    );

    await oweTallies(db, { assignmentIds: [assignmentId] });

    return {
      after: { enrollmentId, files: fileUrls.length, state: "handedIn" },
      before: { enrollmentId, files: work.fileUrls.length, state: work.state },
      output: { claimed, files: toShownFiles({ fileUrls }), workId: work.id },
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

/**
 * Where one of its files is kept, for whoever may read this student's work. A family has only the page of a check of
 * early writing, once their teacher showed it.
 */
export const seeWorkFile = defineSchoolRead({
  area: "work",
  audiences: ["staff", "student", "family"],
  input: z.strictObject({ name: z.string(), workId: uuidSchema() }),
  name: "seeWorkFile",
  output: z.object({ pathname: z.string().nullable() }),
  run: async ({ actor, db }, { name, workId }) => {
    const isFamily = actor.audience === "family";

    const work = await db.query.works.findFirst({
      where: {
        id: workId,
        ...(isFamily && { assignment: EARLY_CHECK, sentAt: { isNotNull: true } }),
      },
    });

    return { pathname: work?.fileUrls.find((one) => getWorkFileName(one) === name) ?? null };
  },
  target: ({ workId }) => ({ work: workId }),
});
