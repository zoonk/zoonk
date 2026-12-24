import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { whySchema } from "../marks/close-again";
import { settleClosedTest } from "../marks/settle-test";
import { answerQuestions } from "../work/answer-questions";
import { getQuestionPoints, gradeQuestion } from "../work/grade-question";
import { getWorkFileName, getWorkFolder } from "../work/hand-in-task";
import { readShownAnswer } from "../work/question-answer";
import { rereadAnswer } from "../work/record-answers";
import { endTry } from "./end-try";
import { holdTest } from "./hold-test";
import { MOST_QUESTIONS, type TestSheet } from "./test-rules";

const MOST_CHOICES = 6;

const choiceSchema = z
  .int()
  .min(0)
  .max(MOST_CHOICES - 1);

const saveSheetInput = z.strictObject({
  answers: z
    .array(
      z.strictObject({
        /** Where the filled bubble is, from the first. Null for a row left blank. */
        choice: choiceSchema.nullable(),
        /** Made on the phone, so sending it twice saves it once. */
        id: uuidSchema(),
        /** They wrote in its box, and the phone cut it out of the page. */
        picture: z.boolean().default(false),
        questionId: uuidSchema(),
      }),
    )
    .max(MOST_QUESTIONS),
  assignmentId: uuidSchema(),
  at: z.iso.datetime(),
  /** Who read it, as their phone was told when it opened. */
  by: uuidSchema(),
  /** Whose it is, for one nobody read yet: the name printed on it, or the one the teacher gave it. */
  enrollmentId: uuidSchema(),
  /** What its printed code says, which is what tells one paper from another. */
  sheet: z.int().min(1),
  /** Only where it moves a mark in a term that's closed. */
  why: whySchema.optional(),
});

export type SaveSheet = z.input<typeof saveSheetInput>;

/**
 * The work a sheet is. A sheet is one student's for good: once it was read it's of whoever has it by now,
 * whoever the phone thought it was. The test is held, so two phones take turns.
 */
async function openSheetWork({
  assignmentId,
  classId,
  db,
  enrollmentId,
  now,
  sheet: { number, variant },
}: {
  assignmentId: string;
  classId: string;
  db: SchoolsDb;
  enrollmentId: string;
  now: Date;
  sheet: Pick<TestSheet, "number" | "variant">;
}) {
  const bySheet = { assignmentSheet: { assignmentId, sheet: number } };
  const read = await db.work.findUnique({ where: bySheet });

  if (read) {
    return read;
  }

  const student = await db.enrollment.findFirst({
    select: { personId: true },
    where: { classId, id: enrollmentId },
  });

  if (!student) {
    return refuse("notInClass");
  }

  const { personId } = student;

  await db.work.createMany({
    data: { assignmentId, classId, enrollmentId, personId, sheet: number, startedAt: now, variant },
    skipDuplicates: true,
  });

  // They already wrote on another one.
  return (await db.work.findUnique({ where: bySheet })) ?? refuse("otherSheet");
}

/**
 * One page a phone read. The same one again changes nothing: the first answer to each question stands, and a
 * person who sees it was read wrong says so with `rereadSheet`. The test is in once every row of its sheet is,
 * the blank ones too, so a page that never came is missing and never a zero.
 */
export const saveSheet = defineSchoolChange({
  alsoChanges: ["learning", "marks", "results"],
  area: "work",
  fromQueue: true,
  input: saveSheetInput,
  name: "saveSheet",
  needsSecondStep: ({ why }) => why !== undefined,
  output: z.object({
    /** False when this sheet had been read before. */
    isNew: z.boolean(),
    /** Where the pictures sent with it go. A sheet sent again names the same ones, so none is lost or left over. */
    pictures: z.array(z.string()),
  }),
  run: async (
    { actor, db, may, now, school, target },
    { answers, assignmentId, at, by, enrollmentId, sheet: number, why },
  ) => {
    if (by !== actor.personId) {
      return refuse("otherPerson");
    }

    const test = await holdTest(db, assignmentId);
    const sheet = test.rules.sheets.find((one) => one.number === number) ?? refuse("otherTest");

    const work = await openSheetWork({
      assignmentId,
      classId: target.classId ?? "",
      db,
      enrollmentId,
      now,
      sheet,
    });

    const readAt = new Date(at);
    const folder = getWorkFolder({ assignmentId, schoolId: school.id });
    const toPicture = (id: string) => `${folder}/${id}.webp`;

    const recorded = await answerQuestions({
      answers: answers.map(({ choice, id, picture, questionId }) => ({
        answer: choice === null ? null : { selectedIndex: choice },
        answeredAt: readAt > now ? now : readAt,
        questionId,
        submissionId: id,
        via: "sheet" as const,
        work,
        ...(picture && { picture: getWorkFileName(toPicture(id)) }),
      })),
      assignmentId,
      db,
      timeZone: school.timeZone,
    });

    const fresh = answers.filter((_, index) => recorded[index]?.status === "recorded");
    const files = fresh.flatMap(({ id, picture }) => (picture ? [toPicture(id)] : []));

    if (files.length > 0) {
      await db.work.update({
        data: { fileUrls: { push: files } },
        where: { id: work.id },
      });
    }

    const rowsIn = await db.workAnswer.count({ where: { workId: work.id } });

    if (rowsIn === test.content.versions[sheet.variant]?.length) {
      await endTry({ db, finishedAt: now, workId: work.id });
    }

    const settled = await settleClosedTest({
      assignmentId,
      db,
      enrollmentIds: [work.enrollmentId],
      now,
      school,
      who: { mayChangeClosed: may("see", "results"), why },
    });

    return {
      after: {
        answers: fresh.length,
        enrollmentId: work.enrollmentId,
        sheet: number,
        ...settled,
      },
      before: why ? {} : null,
      output: {
        isNew: fresh.length > 0,
        pictures: answers
          .filter(({ picture }) => picture)
          .map(({ id }) => toPicture(id))
          .filter((pathname) => [...work.fileUrls, ...files].includes(pathname)),
      },
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

/** What one row of a sheet really says, once a person looked at the paper. */
export const rereadSheet = defineSchoolChange({
  alsoChanges: ["learning", "marks", "results"],
  area: "work",
  input: z.strictObject({
    assignmentId: uuidSchema(),
    choice: choiceSchema.nullable(),
    enrollmentId: uuidSchema(),
    questionId: uuidSchema(),
    /** Only where it moves a mark in a term that's closed. */
    why: whySchema.optional(),
  }),
  name: "rereadSheet",
  needsSecondStep: ({ why }) => why !== undefined,
  output: z.object({}),
  run: async (
    { actor, db, may, now, school },
    { assignmentId, choice, enrollmentId, questionId, why },
  ) => {
    const { content } = await holdTest(db, assignmentId);

    const answer = await db.workAnswer.findFirst({
      include: { work: { select: { variant: true } } },
      where: { assignmentId, questionKey: questionId, via: "sheet", work: { enrollmentId } },
    });

    const question = content.questions.find(({ id }) => id === questionId);

    const asked = content.versions[answer?.work.variant ?? "A"]?.find(
      (one) => one.questionId === questionId,
    );

    if (!answer || !question || !asked || asked.choices.length === 0) {
      return refuse("notOnTheirSheet");
    }

    const given =
      choice === null
        ? null
        : readShownAnswer({ answer: { selectedIndex: choice }, choices: asked.choices, question });

    const { picked, verdict } = gradeQuestion({ answer: given, question });

    await rereadAnswer({
      answerId: answer.id,
      db,
      given,
      markedById: actor.personId,
      picked,
      points: getQuestionPoints({ question, verdict }),
      timeZone: school.timeZone,
      verdict,
    });

    const settled = await settleClosedTest({
      assignmentId,
      db,
      enrollmentIds: [enrollmentId],
      now,
      school,
      who: { mayChangeClosed: may("see", "results"), why },
    });

    return {
      after: { enrollmentId, questionId, verdict, ...settled },
      before: { verdict: answer.verdict },
      output: {},
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
