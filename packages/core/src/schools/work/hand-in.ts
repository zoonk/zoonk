import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import {
  type HandInStudent,
  checkFile,
  getWorkFileName,
  holdOpenHandIn,
  readHandInTask,
  readWorkText,
  shownFileSchema,
  storedFileSchema,
  toShownFiles,
} from "./hand-in-task";
import { holdWork } from "./hold-work";
import { sealWords } from "./own-words";
import { findStudentInClass } from "./student-in-class";
import { MOST_FILES } from "./work-file-names";

const STUDENT = ["student"] as const;
const MAX_TEXT = 20_000;

const inAssignment = z.strictObject({ assignmentId: uuidSchema() });
const inWork = z.strictObject({ workId: uuidSchema() });
const textSchema = z.string().max(MAX_TEXT);

async function findOwnTask({
  assignmentId,
  classId,
  db,
  personId,
}: {
  assignmentId: string;
  classId: string | null;
  db: SchoolsDb;
  personId: string;
}): Promise<HandInStudent> {
  const found = await findStudentInClass({ classId, db, personId });

  if (!found || !(await readHandInTask(db, assignmentId))) {
    return refuse("notForYou");
  }

  return found.isYearOpen ? found.student : refuse("yearClosed");
}

const ownWork = z.object({ workId: uuidSchema() });

/** Keeps what they've written so far, so a battery that dies loses nothing. */
export const keepDraft = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: inAssignment.extend({ text: textSchema }),
  isOwnWork: true,
  name: "keepDraft",
  output: ownWork,
  run: async ({ actor: { personId }, db, now, target: { classId } }, { assignmentId, text }) => {
    const student = await findOwnTask({ assignmentId, classId, db, personId });
    const work = await holdOpenHandIn({ assignmentId, db, now, student });
    await db.work.update({ data: { words: sealWords([text]) }, where: { id: work.id } });
    return { after: {}, before: null, output: { workId: work.id } };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

const withFiles = ownWork.extend({ files: z.array(shownFileSchema) });

export const addWorkFile = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: inAssignment.extend({ file: storedFileSchema.nullable() }),
  isOwnWork: true,
  name: "addWorkFile",
  output: withFiles,
  run: async ({ actor: { personId }, db, now, target: { classId } }, { assignmentId, file }) => {
    const student = await findOwnTask({ assignmentId, classId, db, personId });
    const work = await holdOpenHandIn({ assignmentId, db, now, student });
    const pathname = file && checkFile({ assignmentId, file });

    if (work.fileUrls.length >= MOST_FILES) {
      return refuse("tooMany");
    }

    const { fileUrls } = await db.work.update({
      data: { fileUrls: [...work.fileUrls, ...(pathname ? [pathname] : [])] },
      where: { id: work.id },
    });

    const output = { files: toShownFiles({ fileUrls }), workId: work.id };
    return { after: {}, before: null, output };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

export const removeWorkFile = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: inAssignment.extend({ name: z.string() }),
  isOwnWork: true,
  name: "removeWorkFile",
  output: withFiles,
  run: async ({ actor: { personId }, db, now, target: { classId } }, { assignmentId, name }) => {
    const student = await findOwnTask({ assignmentId, classId, db, personId });
    const work = await holdOpenHandIn({ assignmentId, db, now, student });
    const fileUrls = work.fileUrls.filter((pathname) => getWorkFileName(pathname) !== name);
    await db.work.update({ data: { fileUrls }, where: { id: work.id } });

    const output = { files: toShownFiles({ fileUrls }), workId: work.id };
    return { after: {}, before: null, output };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

export const handIn = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  /** Null keeps what's there, for work with no text. */
  input: inAssignment.extend({ text: textSchema.nullable() }),
  isOwnWork: true,
  name: "handIn",
  output: ownWork,
  run: async ({ actor: { personId }, db, now, target: { classId } }, { assignmentId, text }) => {
    const student = await findOwnTask({ assignmentId, classId, db, personId });
    const work = await holdOpenHandIn({ assignmentId, db, now, student });
    const written = text ?? readWorkText(work);

    if (!written.trim() && work.fileUrls.length === 0) {
      return refuse("empty");
    }

    await db.work.update({
      data: { finishedAt: now, state: "handedIn", words: written ? sealWords([written]) : null },
      where: { id: work.id },
    });

    return { after: {}, before: null, output: { workId: work.id } };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

/** Until the teacher has read it, it's still the student's to change. */
export const takeBackHandIn = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: inWork,
  isOwnWork: true,
  name: "takeBackHandIn",
  output: ownWork,
  run: async ({ db }, { workId }) => {
    const held = await holdWork(db, workId);
    const task = held && (await readHandInTask(db, held.assignment.id));

    if (!held || !task) {
      return refuse("notForYou");
    }

    if (held.work.state === "finished") {
      return refuse("checked");
    }

    await db.work.update({ data: { finishedAt: null, state: "started" }, where: { id: workId } });

    return { after: {}, before: null, output: { workId } };
  },
  target: ({ workId }) => ({ work: workId }),
});
