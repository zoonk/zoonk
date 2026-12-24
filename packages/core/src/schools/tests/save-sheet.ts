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
import { type ReadTest, holdTest } from "./hold-test";
import { MOST_QUESTIONS } from "./test-rules";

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
  /** Whose it is: the name printed on it, or the one the teacher gave a sheet that has none. */
  enrollmentId: uuidSchema(),
  /** What its printed code says. */
  sheet: z.int().min(1),
});

export type SaveSheet = z.input<typeof saveSheetInput>;

/** Where what was written in a sheet's boxes goes, by answer. */
export function listSheetPictures({
  schoolId,
  sheet: { answers, assignmentId },
}: {
  schoolId: string;
  sheet: Pick<SaveSheet, "answers" | "assignmentId">;
}): { id: string; pathname: string }[] {
  const folder = getWorkFolder({ assignmentId, schoolId });

  return answers
    .filter(({ picture }) => picture)
    .map(({ id }) => ({ id, pathname: `${folder}/${id}.webp` }));
}

function findSheet({ rules }: ReadTest, number: number) {
  return rules.sheets.find((sheet) => sheet.number === number) ?? refuse("otherTest");
}

async function openSheetWork({
  assignmentId,
  classId,
  db,
  enrollmentId,
  now,
  variant,
}: {
  assignmentId: string;
  classId: string;
  db: SchoolsDb;
  enrollmentId: string;
  now: Date;
  variant: string;
}) {
  const student = await db.enrollment.findFirst({
    select: { personId: true },
    where: { classId, id: enrollmentId },
  });

  if (!student) {
    return refuse("notInClass");
  }

  const place = { assignmentId, enrollmentId, try: 1 };

  await db.work.createMany({
    data: {
      ...place,
      classId,
      finishedAt: now,
      personId: student.personId,
      state: "finished",
      variant,
    },
    skipDuplicates: true,
  });

  const work = await db.work.findUniqueOrThrow({ where: { assignmentEnrollmentTry: place } });

  // Someone's second sheet, in another version: its letters would mean other choices.
  return work.variant === variant ? work : refuse("otherVersion");
}

/**
 * One sheet a phone read. The same one again changes nothing: the first answer to each question stands, and a
 * person who sees it was read wrong says so with `rereadSheet`.
 */
export const saveSheet = defineSchoolChange({
  alsoChanges: ["learning", "marks", "results"],
  area: "work",
  fromQueue: true,
  input: saveSheetInput,
  name: "saveSheet",
  notOnPhone: "step",
  output: z.object({
    /** False when this sheet had been read before. */
    isNew: z.boolean(),
    /** Where the pictures sent with it go. A sheet sent again names the same ones, so none is lost or left over. */
    pictures: z.array(z.string()),
  }),
  run: async (
    { actor, db, now, school, target },
    { answers, assignmentId, at, by, enrollmentId, sheet: number },
  ) => {
    if (by !== actor.personId) {
      return refuse("otherPerson");
    }

    const test = await holdTest(db, assignmentId);
    const { variant } = findSheet(test, number);

    const work = await openSheetWork({
      assignmentId,
      classId: target.classId ?? "",
      db,
      enrollmentId,
      now,
      variant,
    });

    const readAt = new Date(at);
    const schoolId = school.id;
    const pictures = listSheetPictures({ schoolId, sheet: { answers, assignmentId } });
    const pathOf = new Map(pictures.map(({ id, pathname }) => [id, pathname]));

    const recorded = await answerQuestions({
      answers: answers.map(({ choice, id, questionId }) => ({
        answer: choice === null ? null : { selectedIndex: choice },
        answeredAt: readAt > now ? now : readAt,
        questionId,
        submissionId: id,
        via: "sheet" as const,
        work,
        ...(pathOf.has(id) && { picture: getWorkFileName(pathOf.get(id) ?? "") }),
      })),
      assignmentId,
      db,
      timeZone: school.timeZone,
    });

    const fresh = answers.filter((_, index) => recorded[index]?.status === "recorded");
    const files = fresh.flatMap(({ id }) => pathOf.get(id) ?? []);

    if (files.length > 0) {
      await db.work.update({
        data: { fileUrls: { push: files }, state: "handedIn" },
        where: { id: work.id },
      });
    }

    return {
      after: { answers: fresh.length, enrollmentId, sheet: number },
      before: null,
      output: {
        isNew: fresh.length > 0,
        pictures: pictures
          .map(({ pathname }) => pathname)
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
