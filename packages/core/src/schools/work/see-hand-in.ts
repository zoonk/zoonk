import "server-only";
import { type Work, foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { nameCourse } from "../classes/name-courses";
import { localizedSchema } from "../places/place-schema";
import { studentPointSchema, toStudentPoints } from "../writing/student-points";
import { textToReadFirstSchema } from "../writing/text-to-read-first";
import { FILE_ANSWERS } from "./file-answers";
import { toSchoolDay } from "./given-rows";
import { readHandInTask, readWorkText, shownFileSchema, toShownFiles } from "./hand-in-task";
import { findReplyTeacher, replyTeacherSchema } from "./reply-teacher";
import { findSelfInClass } from "./student-in-class";
import { findLatestTry, hasReply, isWorkDone, readWorkDecision } from "./work-decision";

const handInSchema = z.object({
  accepts: z.array(z.enum(FILE_ANSWERS)),
  /** Null for one with no day, and once its day is over: something late is only next. */
  dueOn: z.iso.date().nullable(),
  files: z.array(shownFileSchema),
  isYearOpen: z.boolean(),
  languages: z.array(z.string()),
  prompt: z.string(),
  /** What a text is read for, so nobody is read for something they weren't told. Null for anything else. */
  readFor: z
    .array(z.object({ criterion: z.string(), description: z.string(), id: z.string() }))
    .nullable(),
  /** The teacher's words, and whether they'd like another try. */
  reply: z
    .object({
      again: z.boolean(),
      from: replyTeacherSchema.nullable(),
      /** What they made of a text, about the words it was sent for. */
      points: z.array(studentPointSchema),
      text: z.string(),
      words: z.string(),
    })
    .nullable(),
  /** `handedIn` waits for the teacher, and can still be taken back. */
  state: z.enum(["checked", "handedIn", "open"]),
  subjectKey: z.string(),
  subjectName: localizedSchema,
  text: z.string(),
  /** What to read before writing. */
  texts: z.array(textToReadFirstSchema),
  title: z.string(),
  /** The school's own day, which its due day is named from. */
  today: z.iso.date(),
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
  complete: async (seen) => seen && nameCourse(seen),
  input: z.strictObject({ assignmentId: uuidSchema() }),
  isOnPhone: true,
  name: "seeHandIn",
  needsLessons: true,
  output: handInSchema.nullable(),
  run: async (given, { assignmentId }) => {
    const { db, now, school } = given;
    const found = await findSelfInClass(given);
    const task = await readHandInTask(db, assignmentId);

    if (!found || !task) {
      return null;
    }

    const { classSubject, dueAt } = foundRow(
      await db.query.assignments.findFirst({
        columns: { dueAt: true },
        where: { id: assignmentId },
        with: { classSubject: { columns: { subjectKey: true } } },
      }),
    );

    const tries = await db.query.works.findMany({
      where: { assignmentId, enrollmentId: found.student.id },
    });

    const latest = findLatestTry(tries);
    const replied = findLatestTry(tries.filter((one) => hasReply(one)));
    const decision = replied && readWorkDecision(replied);
    const { rubric, ...asked } = task;
    const { subjectKey } = classSubject;

    return {
      ...asked,
      dueOn: dueAt && dueAt >= now ? toSchoolDay(dueAt, school.timeZone) : null,
      files: latest ? toShownFiles(latest) : [],
      isYearOpen: found.isYearOpen,
      languages: found.rules.languages,
      readFor: rubric,
      reply: replied && {
        again: decision?.again ?? false,
        from: await findReplyTeacher(db, decision),
        points: toStudentPoints({
          age: found.age,
          points: decision?.points ?? [],
          rubric: rubric ?? [],
        }),
        text: readWorkText(replied),
        words: replied.reply ?? "",
      },
      state: getHandInState(tries),
      subjectKey,
      subjectName: found.rules.subjects.find(({ key }) => key === subjectKey)?.name ?? {
        en: subjectKey,
      },
      text: latest ? readWorkText(latest) : "",
      today: toSchoolDay(now, school.timeZone),
      workId: latest?.id ?? null,
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
