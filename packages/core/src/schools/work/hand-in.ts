import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { hasAiLeft } from "../ai/ai-stop";
import { isAiToolChosen } from "../ai/ai-tools";
import { oweWatch } from "../ai/watch-words";
import { areRecordsHeld } from "../data/hold-records";
import { deleteSchoolFiles } from "../data/school-files";
import { startFirstRead } from "../due/start-due-work";
import { oweFirstRead } from "../writing/read-writing";
import { addPaste } from "../writing/text-place";
import {
  type HandInStudent,
  claimFile,
  claimedFileSchema,
  getWorkFileName,
  holdHandIn,
  holdOpenHandIn,
  readHandInTask,
  readWorkText,
  shownFileSchema,
  toShownFiles,
} from "./hand-in-task";
import { holdWork } from "./hold-work";
import { keepBoth, knowsText } from "./keep-both";
import { sealWords } from "./own-words";
import { saveWork } from "./save-work";
import { seeHandIn } from "./see-hand-in";
import { type SelfInClass, findSelfInClass } from "./student-in-class";
import { WORK_FILE_ENDINGS } from "./work-file-names";

const STUDENT = ["student"] as const;
/** Room for two of the longest anybody types (20,000 in each app's box), when two devices each wrote one. */
const MAX_TEXT = 40_100;
/** What a device had read or saved, and a few it sent with no answer. */
const MOST_OVER = 4;

const inAssignment = z.strictObject({ assignmentId: uuidSchema() });
const inWork = z.strictObject({ workId: uuidSchema() });
const textSchema = z.string().max(MAX_TEXT);

/** So words written on another device since are never replaced by a page that didn't show them. */
const overSchema = z
  .array(textSchema)
  .min(1)
  .max(MOST_OVER)
  .meta({
    description:
      "What this page knows the school had: first the text it last read or was answered with, then any it sent since with no answer, oldest first",
  });

async function findOwnTask(
  given: SelfInClass,
  assignmentId: string,
): Promise<{
  student: HandInStudent;
  task: NonNullable<Awaited<ReturnType<typeof readHandInTask>>>;
}> {
  const found = await findSelfInClass(given);
  const task = await readHandInTask(given.db, assignmentId);

  if (!found || !task) {
    return refuse("notForYou");
  }

  return found.isYearOpen ? { student: found.student, task } : refuse("yearClosed");
}

/** With the try they're putting things in, held. */
async function holdOwnTry(given: SelfInClass, assignmentId: string) {
  const { db, now } = given;
  const { student, task } = await findOwnTask(given, assignmentId);
  return { student, task, work: await holdOpenHandIn({ assignmentId, db, now, student }) };
}

const ownWork = z.object({ workId: uuidSchema() });

/** Sent with the words when a long piece of them was pasted since the last time. */
const pasted = z.boolean().default(false);

const keptDraft = ownWork.extend({
  text: z
    .string()
    .nullable()
    .meta({
      description:
        "What the school has now, when another device wrote since and it kept both. Null when it's what was sent",
    }),
});

/**
 * Keeps what they've written so far, so a battery that dies loses nothing, and so does going on with it on
 * another device.
 */
export const keepDraft = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: inAssignment.extend({ over: overSchema, pasted, text: textSchema }),
  isOnPhone: true,
  isOwnWork: true,
  name: "keepDraft",
  needsLessons: true,
  output: keptDraft,
  run: async (given, { assignmentId, over, pasted: hasPasted, text }) => {
    const { db, now } = given;
    const { work } = await holdOwnTry(given, assignmentId);
    const kept = keepBoth({ atSchool: readWorkText(work), over, text });

    if (kept.length > MAX_TEXT) {
      return refuse("tooLong");
    }

    foundRow(
      await db
        .update(tables.works)
        .set({ ...addPaste({ hasPasted, now, work }), words: sealWords([kept]) })
        .where(eq(tables.works.id, work.id))
        .returning({ id: tables.works.id }),
    );

    const output = { text: kept === text ? null : kept, workId: work.id };
    return { after: {}, before: null, output };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
  // Handed in on another device since, which the page then shows.
  whenChanged: {
    ask: ({ assignmentId }) => ({ assignmentId }),
    reason: "handedIn",
    see: seeHandIn,
  },
});

const withFiles = ownWork.extend({ files: z.array(shownFileSchema) });

async function saveFiles(
  db: SelfInClass["db"],
  { fileUrls, workId }: { fileUrls: string[]; workId: string },
): Promise<z.output<typeof withFiles>> {
  foundRow(
    await db
      .update(tables.works)
      .set({ fileUrls })
      .where(eq(tables.works.id, workId))
      .returning({ id: tables.works.id }),
  );

  return { files: toShownFiles({ fileUrls }), workId };
}

/** What a student adds. `storeOwnWorkFile` asks for it, and stores the file where this says. */
export const addWorkFile = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: inAssignment.extend({ ending: z.enum(WORK_FILE_ENDINGS) }),
  isOwnWork: true,
  name: "addWorkFile",
  needsLessons: true,
  output: withFiles.extend({ claimed: claimedFileSchema }),
  run: async (given, { assignmentId, ending }) => {
    const { db, school } = given;
    const { task, work } = await holdOwnTry(given, assignmentId);
    const claimed = claimFile({ accepts: task.accepts, ending, schoolId: school.id, work });

    const fileUrls = [...work.fileUrls, claimed.pathname];
    const saved = await saveFiles(db, { fileUrls, workId: work.id });
    return { after: {}, before: null, output: { ...saved, claimed } };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

/**
 * The file goes before the row that names it, so none is ever left behind. An earlier try may show the same one,
 * and then it stays with that.
 */
export const removeWorkFile = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: inAssignment.extend({ name: z.string() }),
  isOnPhone: true,
  isOwnWork: true,
  name: "removeWorkFile",
  needsLessons: true,
  output: withFiles,
  run: async (given, { assignmentId, name }) => {
    const { db, school } = given;
    const { student, work } = await holdOwnTry(given, assignmentId);
    const isRemoved = (pathname: string) => getWorkFileName(pathname) === name;
    const fileUrls = work.fileUrls.filter((pathname) => !isRemoved(pathname));

    const earlier = await db.query.works.findMany({
      columns: { fileUrls: true },
      where: { assignmentId, enrollmentId: student.id, id: { ne: work.id } },
    });

    const kept = new Set(earlier.flatMap((one) => one.fileUrls));

    await deleteSchoolFiles({
      paths: work.fileUrls.filter((pathname) => isRemoved(pathname) && !kept.has(pathname)),
      schoolId: school.id,
    });

    const output = await saveFiles(db, { fileUrls, workId: work.id });
    return { after: {}, before: null, output };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

/** Hands in only the words they see: refused as `changed` when the school has newer ones. */
export const handIn = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  /** Null keeps what's there, for work with no text. */
  input: inAssignment.extend({ over: overSchema, pasted, text: textSchema.nullable() }),
  isOnPhone: true,
  isOwnWork: true,
  name: "handIn",
  needsLessons: true,
  /** `isToRead` when a first read is owed before the teacher's: `startFirstRead` begins it. */
  output: ownWork.extend({ isToRead: z.boolean() }),
  run: async (given, { assignmentId, over, pasted: hasPasted, text }) => {
    const { db, now, school } = given;
    const { student, task } = await findOwnTask(given, assignmentId);

    // Every hold takes one lock for the school, so a class handing in at once asks for it only over what's there.
    const sent = await db.query.works.findFirst({
      columns: { id: true },
      where: { assignmentId, enrollmentId: student.id, state: "handedIn" },
    });

    const shown = { id: student.id };
    const isHeld = sent && (await areRecordsHeld(db, { now, schoolId: school.id, shown }));
    const work = await holdHandIn({ assignmentId, db, now, student });
    const atSchool = readWorkText(work);
    const written = text ?? atSchool;

    if (work.state === "handedIn" && written === atSchool) {
      return { after: {}, before: null, output: { isToRead: false, workId: work.id } };
    }

    if (isHeld) {
      return refuse("held");
    }

    // Another device handed it in a moment ago, so nobody asked whether it may change.
    const isJustSent = work.state === "handedIn" && !sent;

    if (isJustSent || !knowsText({ atSchool, over, text: written })) {
      return refuse("changed");
    }

    if (!written.trim() && work.fileUrls.length === 0) {
      return refuse("empty");
    }

    await saveWork(db, {
      id: work.id,
      set: {
        ...addPaste({ hasPasted, now, work }),
        finishedAt: now,
        // What was suggested about other words says nothing of these.
        firstRead: null,
        state: "handedIn",
        words: written ? sealWords([written]) : null,
      },
    });

    const isWatched =
      Boolean(written && task.rubric?.length) && isAiToolChosen(school.settings, "writing");

    const isToRead =
      isWatched && hasAiLeft({ aiStop: school.aiStop, now, startedAt: work.startedAt });

    if (isToRead) {
      await oweFirstRead({ db, now, workId: work.id });
    } else if (isWatched) {
      // With nothing left for the first read, somebody who needs a person is still looked for.
      await oweWatch(db, { now, rowId: work.id });
    }

    return { after: {}, before: null, output: { isToRead, workId: work.id } };
  },
  starts: ({ output }) => {
    if (output.isToRead) {
      startFirstRead();
    }
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

/**
 * Until the teacher has read it, it's still the student's to change. What was handed in is the school's too, so it
 * stays while the student's records are held. Before that it's only a draft.
 */
export const takeBackHandIn = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: inWork,
  isOnPhone: true,
  isOwnWork: true,
  name: "takeBackHandIn",
  needsLessons: true,
  output: ownWork,
  run: async ({ db, now, school }, { workId }) => {
    const shown = { works: { id: workId } };

    if (await areRecordsHeld(db, { now, schoolId: school.id, shown })) {
      return refuse("held");
    }

    const held = await holdWork(db, workId);
    const task = held && (await readHandInTask(db, held.assignment.id));

    if (!held || !task) {
      return refuse("notForYou");
    }

    if (held.work.state === "finished") {
      return refuse("checked");
    }

    // What was suggested about these words says nothing of the next ones.
    await saveWork(db, {
      id: workId,
      set: { finishedAt: null, firstRead: null, state: "started" },
    });

    return { after: {}, before: null, output: { workId } };
  },
  target: ({ workId }) => ({ work: workId }),
});
