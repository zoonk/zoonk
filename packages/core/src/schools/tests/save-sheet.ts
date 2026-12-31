import "server-only";
import { type Filter, eq, foundRow, sql, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { whySchema } from "../marks/change-closed";
import { holdClosedTest } from "../marks/settle-test";
import { listRoundTakers } from "../rounds/round-takers";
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
        /** Two bubbles are filled and a person says both are meant: an answer, and never the right one. */
        isBoth: z.boolean().default(false),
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
});

export type SaveSheet = z.input<typeof saveSheetInput>;

/** A row as it's graded. Two filled bubbles are no choice at all, but its student didn't leave it blank. */
function toSheetAnswer({ choice, isBoth }: { choice: number | null; isBoth: boolean }) {
  if (isBoth) {
    return { dontKnow: true } as const;
  }

  return choice === null ? null : { selectedIndex: choice };
}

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
  roundTestId,
  sheet: { number, variant },
}: {
  assignmentId: string;
  classId: string;
  db: SchoolsDb;
  enrollmentId: string;
  now: Date;
  /** Set for a copy of a test many classes take, which isn't everyone's in a class of several grades. */
  roundTestId: string | null;
  sheet: Pick<TestSheet, "number" | "variant">;
}) {
  const bySheet = { assignmentId, sheet: number } satisfies Filter<"works">;
  const read = await db.query.works.findFirst({ where: bySheet });

  if (read) {
    return read;
  }

  const student = await db.query.enrollments.findFirst({
    columns: { personId: true },
    where: { classId, id: enrollmentId },
  });

  const takers = roundTestId && (await listRoundTakers(db, [assignmentId])).get(assignmentId);

  if (!student || (takers && !takers.has(enrollmentId))) {
    return refuse("notInClass");
  }

  const { personId } = student;

  await db
    .insert(tables.works)
    .values({
      assignmentId,
      classId,
      enrollmentId,
      personId,
      sheet: number,
      startedAt: now,
      variant,
    })
    .onConflictDoNothing();

  // They already wrote on another one.
  return (await db.query.works.findFirst({ where: bySheet })) ?? refuse("otherSheet");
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
    const sheet = test.rules.sheets.find((one) => one.number === number) ?? refuse("otherTest");

    const work = await openSheetWork({
      assignmentId,
      classId: target.classId ?? "",
      db,
      enrollmentId,
      now,
      roundTestId: test.row.roundTestId,
      sheet,
    });

    const readAt = new Date(at);
    const schoolId = school.id;
    const pictures = listSheetPictures({ schoolId, sheet: { answers, assignmentId } });
    const pathOf = new Map(pictures.map(({ id, pathname }) => [id, pathname]));

    const recorded = await answerQuestions({
      answers: answers.map(({ choice, id, isBoth, questionId }) => ({
        answer: toSheetAnswer({ choice, isBoth }),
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
      foundRow(
        await db
          .update(tables.works)
          .set({ fileUrls: sql`${tables.works.fileUrls} || ${sql.param(files)}::text[]` })
          .where(eq(tables.works.id, work.id))
          .returning({ id: tables.works.id }),
      );
    }

    const rowsIn = await db.$count(tables.workAnswers, eq(tables.workAnswers.workId, work.id));

    if (rowsIn === test.content.versions[sheet.variant]?.length) {
      await endTry({ db, finishedAt: now, workId: work.id });
    }

    return {
      after: { answers: fresh.length, enrollmentId: work.enrollmentId, sheet: number },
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
    const closed = await holdClosedTest({ assignmentId, db, now, school });

    const answer = await db.query.workAnswers.findFirst({
      where: { assignmentId, questionKey: questionId, via: "sheet", work: { enrollmentId } },
      with: { work: { columns: { variant: true } } },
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

    const settled = await closed.settle({ mayChangeClosed: may("see", "results"), why });

    return {
      after: { enrollmentId, questionId, verdict, ...settled },
      before: { verdict: answer.verdict },
      output: {},
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
