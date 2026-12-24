import "server-only";
import { type Work } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { localizedSchema } from "../places/place-schema";
import { FILE_ANSWERS } from "./assignment-content";
import { readHandInTask, readWorkText, shownFileSchema, toShownFiles } from "./hand-in-task";
import { findStudentInClass } from "./student-in-class";
import { findLatestTry, isWorkDone, readWorkDecision } from "./work-decision";

const handInSchema = z.object({
  accepts: z.array(z.enum(FILE_ANSWERS)),
  files: z.array(shownFileSchema),
  isYearOpen: z.boolean(),
  languages: z.array(z.string()),
  prompt: z.string(),
  /** The teacher's words, and whether they'd like another try. */
  reply: z.object({ again: z.boolean(), words: z.string() }).nullable(),
  /** `handedIn` waits for the teacher, and can still be taken back. */
  state: z.enum(["checked", "handedIn", "open"]),
  subjectKey: z.string(),
  subjectName: localizedSchema,
  text: z.string(),
  title: z.string(),
  workId: uuidSchema().nullable(),
});

export type HandIn = z.output<typeof handInSchema>;

function getHandInState(tries: readonly Work[]): HandIn["state"] {
  const latest = findLatestTry(tries);

  if (latest?.state === "handedIn") {
    return "handedIn";
  }

  return isWorkDone(tries) ? "checked" : "open";
}

/** What was asked and what the student has put in so far. */
export const seeHandIn = defineSchoolRead({
  area: "learning",
  audiences: ["student"],
  input: z.strictObject({ assignmentId: uuidSchema() }),
  name: "seeHandIn",
  output: handInSchema.nullable(),
  run: async ({ actor, db, target }, { assignmentId }) => {
    const { classId } = target;
    const found = await findStudentInClass({ classId, db, personId: actor.personId });
    const task = await readHandInTask(db, assignmentId);

    if (!found || !task) {
      return null;
    }

    const { classSubject } = await db.assignment.findUniqueOrThrow({
      select: { classSubject: { select: { subjectKey: true } } },
      where: { id: assignmentId },
    });

    const tries = await db.work.findMany({
      where: { assignmentId, enrollmentId: found.student.id },
    });

    const latest = findLatestTry(tries);
    const replied = findLatestTry(tries.filter(({ sentAt }) => sentAt !== null));
    const { subjectKey } = classSubject;

    return {
      ...task,
      files: latest ? toShownFiles(latest) : [],
      isYearOpen: found.isYearOpen,
      languages: found.rules.languages,
      reply: replied?.reply
        ? { again: readWorkDecision(replied)?.again ?? false, words: replied.reply }
        : null,
      state: getHandInState(tries),
      subjectKey,
      subjectName: found.rules.subjects.find(({ key }) => key === subjectKey)?.name ?? {
        en: subjectKey,
      },
      text: latest ? readWorkText(latest) : "",
      workId: latest?.id ?? null,
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
