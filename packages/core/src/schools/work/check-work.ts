import "server-only";
import { type WorkAnswer, eq, foundRow, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { listClassmates } from "../attendance/expected-students";
import { shownNameSchema } from "../day/see-class";
import { whySchema } from "../marks/change-closed";
import { holdClosedTest } from "../marks/settle-test";
import { endTry } from "../tests/end-try";
import { keepsResults } from "../tests/keeps-results";
import { mayReadResults } from "../tests/may-read-results";
import { isTryOver } from "../tests/test-clock";
import { readTestRules } from "../tests/test-rules";
import { findPointsProblem } from "../writing/points-problem";
import { MOST_POINTS, stepsSchema } from "../writing/rubric-point";
import { decidedPointSchema } from "../writing/writing-points";
import { toWritingToCheck, writingToCheckSchema } from "../writing/writing-to-check";
import { WAITING_ANSWERS, findWorkState, listQuestionTexts } from "./given-rows";
import { readHandInTask, readWorkText, shownFileSchema, toShownFiles } from "./hand-in-task";
import { holdWork } from "./hold-work";
import { openWords } from "./own-words";
import { decideAnswer } from "./record-answers";
import { readSavedAnswer } from "./saved-answer";
import { getPoints, isForTeacher, listExpected } from "./teacher-answer";
import { type WorkDecision, findLatestTry, readWorkDecision } from "./work-decision";
import { getWorkFileKind } from "./work-file-names";

const MAX_WORDS = 2000;

const wordsSchema = z.string().trim().max(MAX_WORDS);

const toCheckSchema = z.object({
  items: z.array(
    z.object({
      /** Null for something handed in whole. */
      answer: z
        .object({ expected: z.string().nullable(), id: z.string(), question: z.string() })
        .nullable(),
      files: z.array(shownFileSchema),
      name: shownNameSchema,
      /** What the teacher already wrote about this try. */
      reply: z.string(),
      text: z.string(),
      workId: z.string(),
      /** For a text, what it's read for and what was made of it so far. */
      writing: writingToCheckSchema.nullable(),
    }),
  ),
  prompt: z.string().nullable(),
  /** What each point a text is read for asks. */
  rubric: z.array(
    z.object({
      criterion: z.string(),
      description: z.string(),
      id: uuidSchema(),
      steps: stepsSchema,
    }),
  ),
  timeZone: z.string(),
});

export type ToCheck = z.output<typeof toCheckSchema>;

/** What they wrote on paper for one question, cut out of their sheet. */
function toAnswerFiles({ answer }: Pick<WorkAnswer, "answer">) {
  const { picture } = readSavedAnswer(answer);
  return picture ? [{ kind: getWorkFileKind(picture), name: picture }] : [];
}

/** What only a teacher can read, one question at a time and all its students together. */
export const seeToCheck = defineSchoolRead({
  area: "work",
  input: z.strictObject({ assignmentId: uuidSchema(), personId: uuidSchema().optional() }),
  name: "seeToCheck",
  output: toCheckSchema,
  run: async ({ db, now, school, target, teaches }, { assignmentId, personId }) => {
    const assignment = foundRow(
      await db.query.assignments.findFirst({ where: { id: assignmentId } }),
    );

    const { timeZone } = school;

    const mayRead =
      assignment.kind !== "test" ||
      mayReadResults({ now, rules: readTestRules(assignment.rules), teaches, timeZone });

    const task = await readHandInTask(db, assignmentId);

    const isHandIn = task !== null;

    const all = await db.query.works.findMany({
      extras: WAITING_ANSWERS,
      where: { assignmentId, ...(personId && { personId }) },
      with: { answers: { where: { verdict: "waiting" } } },
    });

    const works = [...Map.groupBy(all, ({ enrollmentId }) => enrollmentId).values()].flatMap(
      (tries) => {
        const state = findWorkState({ asked: assignment, now, tries });
        const latest = findLatestTry(tries.filter((one) => !isHandIn || one.state !== "started"));

        // For one student, also what they handed in and was read already.
        if (!latest || !mayRead || (state !== "toCheck" && !(isHandIn && personId))) {
          return [];
        }

        // An older try of a task was answered with "another try", and of a test only the latest counts.
        return isHandIn || assignment.kind === "test" ? [latest] : tries;
      },
    );

    const students = await listClassmates({
      db,
      school,
      where: {
        classId: target.classId ?? "",
        id: { in: works.map(({ enrollmentId }) => enrollmentId) },
      },
    });

    const inOrder = students.flatMap(({ enrollmentId, name }) =>
      works
        .filter((work) => work.enrollmentId === enrollmentId)
        .map((work) => ({ ...work, name, reply: work.reply ?? "" })),
    );

    if (task) {
      const { prompt, rubric } = task;

      return {
        items: inOrder.map((work) => ({
          answer: null,
          files: toShownFiles(work),
          name: work.name,
          reply: work.reply,
          text: readWorkText(work),
          workId: work.id,
          writing:
            rubric &&
            toWritingToCheck({
              rubric,
              tries: all.filter(({ enrollmentId }) => enrollmentId === work.enrollmentId),
              work,
            }),
        })),
        prompt,
        rubric: rubric ?? [],
        timeZone,
      };
    }

    const texts = listQuestionTexts(assignment);
    const expected = listExpected(assignment.content);
    const keys = [...texts.keys()];

    const items = inOrder.flatMap((work) =>
      work.answers.map((answer) => ({
        answer: {
          expected: expected.get(answer.questionKey) ?? null,
          id: answer.id,
          question: texts.get(answer.questionKey) ?? "",
        },
        files: toAnswerFiles(answer),
        key: keys.indexOf(answer.questionKey),
        name: work.name,
        reply: work.reply,
        text: answer.words ? openWords(answer.words).filter(Boolean).join("\n") : "",
        workId: work.id,
        writing: null,
      })),
    );

    return { items: items.toSorted((a, b) => a.key - b.key), prompt: null, rubric: [], timeZone };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

/** Words a teacher sends back, kept with the try. Nothing written leaves what's there. */
function toReply({ now, words }: { now: Date; words: string }) {
  return words ? { reply: words, sentAt: now } : {};
}

/**
 * A teacher's word on an answer code couldn't judge, or on one a model read before them. `waiting` puts it
 * back as it was.
 */
export const checkAnswer = defineSchoolChange({
  alsoChanges: ["learning", "marks", "results"],
  area: "work",
  input: z.strictObject({
    answerId: uuidSchema(),
    verdict: z.enum(["right", "waiting", "wrong"]),
    /** Only where it moves a mark in a term that's closed. */
    why: whySchema.optional(),
    words: wordsSchema,
    workId: uuidSchema(),
  }),
  name: "checkAnswer",
  needsSecondStep: ({ why }) => why !== undefined,
  output: z.object({ verdict: z.enum(["right", "waiting", "wrong"]) }),
  run: async (
    { actor, db, may, now, school, teaches },
    { answerId, verdict, why, words, workId },
  ) => {
    const held = await holdWork(db, workId);
    const answer = await db.query.workAnswers.findFirst({ where: { id: answerId, workId } });

    // What code marked by a key is changed by correcting the key, for everyone.
    if (!held || !answer || !isForTeacher(answer)) {
      return refuse("notTheirs");
    }

    const { assignment, work } = held;
    const closed = await holdClosedTest({ assignmentId: assignment.id, db, now, school });

    // Until a test is over, what they wrote can still become something else.
    if (assignment.kind === "test") {
      const rules = readTestRules(assignment.rules);

      if (
        !mayReadResults({ now, rules, teaches, timeZone: school.timeZone }) ||
        keepsResults(assignment, now) ||
        !isTryOver({ closesAt: assignment.dueAt, now, work })
      ) {
        return refuse("notHandedIn");
      }

      await endTry({ db, finishedAt: work.endsAt ?? now, workId });
    }

    const { questionKey } = answer;
    const worth = getPoints({ content: assignment.content, questionKey });
    const isUndone = verdict === "waiting";
    const points = { right: worth, waiting: null, wrong: worth && 0 }[verdict];

    await decideAnswer({
      answerId,
      db,
      markedById: isUndone ? null : actor.personId,
      points,
      timeZone: school.timeZone,
      verdict,
    });

    if (words || isUndone) {
      await db
        .update(tables.works)
        .set({ ...toReply({ now, words }), ...(isUndone && { state: "handedIn" }) })
        .where(matching.works({ id: workId, state: { ne: "started" } }));
    }

    const settled = await closed.settle({ mayChangeClosed: may("see", "results"), why });

    return {
      after: { verdict, words: words || null, ...settled },
      before: { verdict: answer.verdict, words: work.reply },
      output: { verdict },
    };
  },
  target: ({ workId }) => ({ work: workId }),
});

async function hasNewerTry(
  db: SchoolsDb,
  work: { assignmentId: string; enrollmentId: string; id: string },
) {
  const { assignmentId, enrollmentId } = work;

  const latest = findLatestTry(
    await db.query.works.findMany({ where: { assignmentId, enrollmentId } }),
  );

  return latest?.id !== work.id;
}

function toFields(decision: WorkDecision | null, reply: string | null) {
  return { again: decision?.again ?? null, words: reply };
}

/** A teacher has read a try: it's done, or they'd like another one. `unchecked` puts it back. */
export const checkWork = defineSchoolChange({
  alsoChanges: ["learning"],
  area: "work",
  input: z.strictObject({
    /** For a text, what the teacher made of each point, whoever suggested it. */
    points: z.array(decidedPointSchema).max(MOST_POINTS).optional(),
    result: z.enum(["again", "done", "unchecked"]),
    words: wordsSchema,
    workId: uuidSchema(),
  }),
  name: "checkWork",
  output: z.object({ workId: uuidSchema() }),
  run: async ({ actor, db, now }, { points = [], result, words, workId }) => {
    const held = await holdWork(db, workId);

    if (!held || held.work.state === "started") {
      return refuse("notHandedIn");
    }

    const { assignment, work } = held;

    // They've already started again.
    if (await hasNewerTry(db, work)) {
      return refuse("newerTry");
    }

    const task = await readHandInTask(db, assignment.id);
    const said = points.filter(({ level, reason }) => level !== null || reason !== "");
    const rubric = task?.rubric ?? [];
    const problem = findPointsProblem({ points: said, rubric, text: readWorkText(work) });

    if (problem) {
      return refuse(problem);
    }

    const decision =
      result === "unchecked"
        ? null
        : {
            again: result === "again",
            byId: actor.personId,
            ...(said.length > 0 && { points: said }),
          };

    const isReadWhole = task !== null;

    foundRow(
      await db
        .update(tables.works)
        .set({
          ...toReply({ now, words }),
          ...(said.length > 0 && { reply: words || null, sentAt: now }),
          ...(result === "unchecked" && { reply: null, sentAt: null }),
          decision: decision ?? null,
          ...(isReadWhole && { state: decision ? "finished" : "handedIn" }),
        })
        .where(eq(tables.works.id, workId))
        .returning({ id: tables.works.id }),
    );

    return {
      after: toFields(decision, words || null),
      before: toFields(readWorkDecision(work), work.reply),
      output: { workId },
    };
  },
  target: ({ workId }) => ({ work: workId }),
});

/** Whether students may open lessons their class hasn't reached. */
export const letGoAhead = defineSchoolChange({
  alsoChanges: ["learning", "work"],
  area: "teaching",
  input: z.strictObject({ classSubjectId: uuidSchema(), mayGoAhead: z.boolean() }),
  name: "letGoAhead",
  output: z.object({ mayGoAhead: z.boolean() }),
  run: async ({ db }, { classSubjectId: id, mayGoAhead }) => {
    const before = foundRow(
      await db.query.classSubjects.findFirst({ columns: { mayGoAhead: true }, where: { id } }),
    );

    foundRow(
      await db
        .update(tables.classSubjects)
        .set({ mayGoAhead })
        .where(eq(tables.classSubjects.id, id))
        .returning({ id: tables.classSubjects.id }),
    );

    return { after: { mayGoAhead }, before, output: { mayGoAhead } };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
