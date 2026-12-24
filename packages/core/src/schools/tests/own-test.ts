import "server-only";
import { DbNull, type Work, type WorkAnswer } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { answerQuestions } from "../work/answer-questions";
import { holdWork } from "../work/hold-work";
import { findOpenTry, openTry } from "../work/open-try";
import { openWords } from "../work/own-words";
import { TRUE_FALSE } from "../work/question-choices";
import { readSavedAnswer } from "../work/saved-answer";
import { showQuestion } from "../work/show-question";
import { findStudentInClass } from "../work/student-in-class";
import { toJson } from "../work/to-json";
import { type ReadTest, readTest } from "./hold-test";
import { countFirst, pickNextFirst } from "./pick-test";
import {
  type TestClock,
  isLeftOver,
  isTimeUp,
  moveClock,
  readClock,
  startClock,
} from "./test-clock";

const STUDENT = ["student"] as const;
const LONGEST_ANSWER_MS = 3_600_000;
const MAX_TEXT = 20_000;

function toSaved({ endsAt, ...place }: TestClock) {
  return { endsAt, place: toJson(place) };
}

const answerSchema = z.union([
  z.strictObject({ selectedIndex: z.int().min(0) }),
  z.strictObject({ number: z.number() }),
  z.strictObject({ text: z.string().max(MAX_TEXT) }),
]);

export type TestAnswer = z.infer<typeof answerSchema>;

export type ShownTestQuestion = ReturnType<typeof showQuestion> & {
  /** What they said so far, in their own version's places. Never whether it was right. */
  own: TestAnswer | null;
};

/** A saved answer back in the places its student's version shows. */
function toOwnAnswer({
  answer: { answer, words },
  choices,
}: {
  answer: Pick<WorkAnswer, "answer" | "words">;
  choices: readonly number[];
}): TestAnswer | null {
  if (words !== null) {
    return { text: openWords(words).join("\n") };
  }

  const { given } = readSavedAnswer(answer);

  const saved = z
    .union([
      z.object({ isTrue: z.boolean() }),
      z.object({ selectedIndex: z.int() }),
      z.object({ number: z.number() }),
    ])
    .safeParse(given).data;

  if (!saved || "number" in saved) {
    return saved ?? null;
  }

  const place = "isTrue" in saved ? TRUE_FALSE.indexOf(saved.isTrue) : saved.selectedIndex;
  const selectedIndex = choices.indexOf(place);
  return selectedIndex === -1 ? null : { selectedIndex };
}

const ownTestSchema = z.object({
  /** The year's first: each question follows from the last answer, so there's no going back. */
  isFirst: z.boolean(),
  isLarge: z.boolean(),
  minutes: z.int().nullable(),
  /** Theirs, once they start. */
  open: z
    .object({
      /** By the server's clock, for a page whose own may be wrong. Null for no clock. */
      leftMs: z.number().nullable(),
      questions: z.array(z.custom<ShownTestQuestion>()),
      workId: uuidSchema(),
    })
    .nullable(),
  questions: z.int(),
  state: z.enum(["closed", "done", "early", "open"]),
  title: z.string(),
});

export type OwnTest = z.output<typeof ownTestSchema>;

/** The test as it was given to this student: nothing for a draft, one on paper, or somebody else's. */
async function findOwnTest({
  assignmentId,
  classId,
  db,
  personId,
}: {
  assignmentId: string;
  classId: string | null;
  db: SchoolsDb;
  personId: string;
}) {
  const [found, test] = [
    await findStudentInClass({ classId, db, personId }),
    await readTest(db, assignmentId),
  ];

  const sheet = test?.rules.sheets.find(({ enrollmentId }) => enrollmentId === found?.student.id);

  return found && test?.isGiven && test.rules.way === "screens"
    ? { ...found, sheet: sheet ?? null, test }
    : null;
}

/** Whoever joined after it was given gets the first version. */
function toVariant(sheet: { variant: string } | null): string {
  return sheet?.variant ?? "A";
}

function getState({
  now,
  test: {
    row: { dueAt, opensAt },
    rules: { tries },
  },
  works,
}: {
  now: Date;
  test: ReadTest;
  works: readonly Work[];
}): OwnTest["state"] {
  const { latest, next } = findOpenTry(works);

  if (latest && !isLeftOver({ closesAt: dueAt, now, work: latest })) {
    return "open";
  }

  if (next > tries || (latest && works.length >= tries)) {
    return "done";
  }

  if (opensAt && now < opensAt) {
    return "early";
  }

  return dueAt && now > dueAt ? "closed" : "open";
}

function showOwnQuestions({
  answers,
  test: { content },
  variant,
}: {
  answers: readonly WorkAnswer[];
  test: ReadTest;
  variant: string;
}): ShownTestQuestion[] {
  return (content.versions[variant] ?? []).flatMap(({ choices, questionId }) => {
    const question = content.questions.find(({ id }) => id === questionId);

    const answer = answers.find(({ questionKey }) => questionKey === questionId);

    return question
      ? [
          {
            ...showQuestion({ choices, question }),
            own: answer ? toOwnAnswer({ answer, choices }) : null,
          },
        ]
      : [];
  });
}

function listLevels({ content, rules }: ReadTest) {
  return content.questions.map(({ id, skillId }) => ({
    id,
    level: rules.levels[id] ?? 0,
    skillId,
  }));
}

/** The question the year's first test asks this student now. Null when it has asked them enough. */
function findNextFirst(answers: readonly WorkAnswer[], test: ReadTest): string | null {
  return pickNextFirst({
    answers: answers
      .toSorted((a, b) => a.answeredAt.getTime() - b.answeredAt.getTime())
      .map(({ questionKey, verdict }) => ({
        isRight: verdict === "right",
        questionId: questionKey,
      })),
    questions: listLevels(test),
  });
}

/** All of a test, or for the year's first only the question that comes now. */
function showOpen(given: Parameters<typeof showOwnQuestions>[0]): ShownTestQuestion[] {
  const { answers, test } = given;
  const questions = showOwnQuestions(given);

  if (!test.rules.isFirst) {
    return questions;
  }

  const next = findNextFirst(answers, test);
  return questions.filter(({ questionId }) => questionId === next);
}

/** A test on a screen as its student sees it. It starts nothing, and says nothing about right or wrong. */
export const seeOwnTest = defineSchoolRead({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject({ assignmentId: uuidSchema() }),
  name: "seeOwnTest",
  output: ownTestSchema.nullable(),
  run: async ({ actor, db, now, target }, { assignmentId }) => {
    const own = await findOwnTest({
      assignmentId,
      classId: target.classId,
      db,
      personId: actor.personId,
    });

    if (!own) {
      return null;
    }

    const { sheet, student, test } = own;

    const works = await db.work.findMany({ where: { assignmentId, enrollmentId: student.id } });
    const state = getState({ now, test, works });
    const { latest } = findOpenTry(works);
    const variant = toVariant(sheet);
    const asked = test.content.versions[variant] ?? [];

    const answers =
      state === "open" && latest
        ? await db.workAnswer.findMany({ where: { workId: latest.id } })
        : [];

    const clock = latest && moveClock({ clock: readClock(latest), closesAt: test.row.dueAt, now });

    return {
      isFirst: test.rules.isFirst,
      isLarge: sheet?.isLarge ?? false,
      minutes: test.rules.minutes,
      open:
        state === "open" && latest
          ? {
              leftMs: clock?.endsAt ? Math.max(0, clock.endsAt.getTime() - now.getTime()) : null,
              questions: showOpen({ answers, test, variant }),
              workId: latest.id,
            }
          : null,
      questions: test.rules.isFirst ? countFirst(listLevels(test)) : asked.length,
      state,
      title: test.row.title ?? "",
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

const startedSchema = z.object({ workId: uuidSchema() });

/** Starts the clock. Opening it again, or in two tabs, goes on with the same one. */
export const startTest = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject({ assignmentId: uuidSchema() }),
  isOwnWork: true,
  name: "startTest",
  output: startedSchema,
  run: async ({ actor, db, now, target }, { assignmentId }) => {
    const own = await findOwnTest({
      assignmentId,
      classId: target.classId,
      db,
      personId: actor.personId,
    });

    if (!own) {
      return refuse("notForYou");
    }

    const { isYearOpen, sheet, student, test } = own;

    if (!isYearOpen) {
      return refuse("yearClosed");
    }

    const works = await db.work.findMany({ where: { assignmentId, enrollmentId: student.id } });
    const state = getState({ now, test, works });

    if (state !== "open") {
      return refuse(state);
    }

    const variant = toVariant(sheet);
    const workId = await openTry({ assignmentId, db, now, student, variant });
    const clock = startClock({ closesAt: test.row.dueAt, minutes: test.rules.minutes, now });

    // Only the one that starts it sets the clock.
    await db.work.updateMany({
      data: toSaved(clock),
      where: { endsAt: null, id: workId, place: { equals: DbNull } },
    });

    return { after: {}, before: null, output: { workId } };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

/** A try still going, with its clock as of now. Refused once its time is up, which also ends it. */
async function holdRunning({ db, now, workId }: { db: SchoolsDb; now: Date; workId: string }) {
  const held = await holdWork(db, workId);

  if (held?.assignment.kind !== "test") {
    return refuse("notATest");
  }

  const { assignment, work } = held;
  const clock = moveClock({ clock: readClock(work), closesAt: assignment.dueAt, now });
  const isOver = work.state !== "started" || isTimeUp(clock, now);
  return { assignment, clock, isOver, work };
}

/** Ends a try: what waits for the teacher goes to them, and a test all read by code is finished. */
async function endWork({
  db,
  finishedAt,
  workId,
}: {
  db: SchoolsDb;
  finishedAt: Date;
  workId: string;
}): Promise<void> {
  const waiting = await db.workAnswer.count({ where: { verdict: "waiting", workId } });

  await db.work.updateMany({
    data: { finishedAt, state: waiting > 0 ? "handedIn" : "finished" },
    where: { id: workId, state: "started" },
  });
}

const beatSchema = z.object({
  isOver: z.boolean(),
  leftMs: z.number().nullable(),
  /** What the year's first test asks after this answer. Null when that was the last, and for any other. */
  next: z.custom<ShownTestQuestion>().nullable(),
});

const OVER = { isOver: true, leftMs: 0, next: null };

function toBeat({ endsAt }: TestClock, now: Date) {
  return {
    isOver: false,
    leftMs: endsAt ? Math.max(0, endsAt.getTime() - now.getTime()) : null,
    next: null,
  };
}

/** The page saying it's still there, and hearing how much time is left by the server's clock. */
export const beatTest = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject({ workId: uuidSchema() }),
  isOwnWork: true,
  name: "beatTest",
  output: beatSchema,
  run: async ({ db, now }, { workId }) => {
    const { clock, isOver, work } = await holdRunning({ db, now, workId });

    if (isOver) {
      await endWork({ db, finishedAt: work.endsAt ?? now, workId });
      return { after: {}, before: null, output: OVER };
    }

    await db.work.update({ data: toSaved(clock), where: { id: workId } });
    return { after: {}, before: null, output: toBeat(clock, now) };
  },
  target: ({ workId }) => ({ work: workId }),
});

/**
 * One answer, which can change until it's handed in: each time is a round of its own and the last one counts.
 * Nothing says whether it's right. One that comes after the time and a minute's grace ends the test with what
 * was saved.
 */
export const answerTest = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject({
    answer: answerSchema,
    durationMs: z.int().min(0),
    questionId: uuidSchema(),
    submissionId: uuidSchema(),
    workId: uuidSchema(),
  }),
  isOwnWork: true,
  name: "answerTest",
  output: beatSchema,
  run: async ({ db, now, school }, { answer, durationMs, questionId, submissionId, workId }) => {
    const { assignment, clock, isOver, work } = await holdRunning({ db, now, workId });

    if (isOver) {
      await endWork({ db, finishedAt: work.endsAt ?? now, workId });
      return { after: {}, before: null, output: OVER };
    }

    const test = await readTest(db, assignment.id);

    if (!test) {
      return refuse("notATest");
    }

    if (test.rules.isFirst) {
      const said = await db.workAnswer.findMany({ where: { workId } });
      const isAgain = said.some((one) => one.submissionId === submissionId);

      if (!isAgain && findNextFirst(said, test) !== questionId) {
        return refuse("otherQuestion");
      }
    } else {
      // The one before goes, unless this is it, sent again by a slow line.
      await db.workAnswer.deleteMany({
        where: { questionKey: questionId, submissionId: { not: submissionId }, workId },
      });
    }

    const [recorded] = await answerQuestions({
      answers: [
        {
          answer,
          answeredAt: now,
          durationMs: Math.min(durationMs, LONGEST_ANSWER_MS),
          questionId,
          submissionId,
          via: "screen",
          work,
        },
      ],
      assignmentId: assignment.id,
      db,
      timeZone: school.timeZone,
    });

    if (recorded?.status === "refused") {
      return refuse("otherQuestion");
    }

    await db.work.update({ data: toSaved(clock), where: { id: workId } });
    const beat = toBeat(clock, now);

    if (!test.rules.isFirst) {
      return { after: {}, before: null, output: beat };
    }

    const answers = await db.workAnswer.findMany({ where: { workId } });
    const [next = null] = showOpen({ answers, test, variant: work.variant ?? "A" });
    return { after: {}, before: null, output: { ...beat, next } };
  },
  target: ({ workId }) => ({ work: workId }),
});

export const handInTest = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject({ workId: uuidSchema() }),
  isOwnWork: true,
  name: "handInTest",
  output: z.object({}),
  run: async ({ db, now }, { workId }) => {
    const { isOver, work } = await holdRunning({ db, now, workId });
    await endWork({ db, finishedAt: isOver ? (work.endsAt ?? now) : now, workId });
    return { after: {}, before: null, output: {} };
  },
  target: ({ workId }) => ({ work: workId }),
});
