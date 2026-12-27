import "server-only";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { inClassOn } from "../attendance/expected-students";
import { holdTest } from "../tests/hold-test";
import { answerQuestions } from "../work/answer-questions";
import {
  type AssignmentContent,
  FIRST_VERSION,
  readAssignmentContent,
} from "../work/assignment-content";
import { toJson } from "../work/to-json";
import { listAway } from "./list-away";
import { CARD_LETTERS, MOST_TEAMS } from "./room-answers";
import { type RoomRules, readRoomRules } from "./room-rules";
import { type RoomSet, listAsked, openRoomSet } from "./room-set";

const MOST_STUDENTS = 200;
const MOST_QUESTIONS = 16;
/** Longer than any set we seal. */
const MOST_SEALED = 200_000;

const placeSchema = z
  .int()
  .min(0)
  .max(CARD_LETTERS.length - 1);

const roomAnswerSchema = z.strictObject({
  at: z.iso.datetime(),
  /** The side that was up, or the choice the teacher tapped. */
  choice: placeSchema,
  enrollmentId: uuidSchema(),
  /** Made on the phone, so sending it twice saves it once. */
  id: uuidSchema(),
  via: z.enum(["card", "tap"]),
});

const saveRoomInput = z.strictObject({
  /** The questions that are over, the ones already saved left out. */
  asked: z
    .array(
      z.strictObject({
        answers: z.array(roomAnswerSchema).max(MOST_STUDENTS),
        /** How many hands went up for each choice, when a teacher counted. */
        hands: z.array(z.int().min(0).max(MOST_STUDENTS)).max(CARD_LETTERS.length).nullable(),
        questionId: uuidSchema(),
      }),
    )
    .min(1)
    .max(MOST_QUESTIONS),
  /** Who asked, as the phone was told when it opened. It can change hands before it sends. */
  by: uuidSchema(),
  classSubjectId: uuidSchema(),
  day: z.iso.date(),
  /** Made on the phone: every send of one check adds to the same one. */
  roomId: uuidSchema(),
  sealed: z.string().max(MOST_SEALED),
  teams: z.array(z.array(uuidSchema()).max(MOST_STUDENTS)).max(MOST_TEAMS),
});

export type SaveRoom = z.input<typeof saveRoomInput>;

type Asked = z.output<typeof saveRoomInput>["asked"];

/** The set's own words for the questions asked so far, in the order the room got them. */
function toContent({
  asked,
  set: { content },
  was,
}: {
  asked: Asked;
  set: RoomSet;
  was: AssignmentContent<"quickCheck"> | null;
}): AssignmentContent<"quickCheck"> {
  const before = was?.versions[FIRST_VERSION] ?? [];
  const wanted = new Set(asked.map(({ questionId }) => questionId));
  before.forEach(({ questionId }) => wanted.delete(questionId));

  const layout = [...wanted].flatMap(
    (id) => content.versions[FIRST_VERSION]?.find(({ questionId }) => questionId === id) ?? [],
  );

  if (layout.length !== wanted.size) {
    return refuse("otherQuestions");
  }

  const added = layout.flatMap(
    ({ questionId }) => content.questions.find(({ id }) => id === questionId) ?? [],
  );

  return {
    questions: [...(was?.questions ?? []), ...added],
    versions: { [FIRST_VERSION]: [...before, ...layout] },
  };
}

/**
 * The check this room answers, held until the change is saved. The first send makes it, for whoever was
 * here, and the next ones add their questions.
 */
async function openCheck({
  asked,
  db,
  here,
  input: { classSubjectId, roomId, teams },
  personId,
  set,
  classId,
}: {
  asked: Asked;
  classId: string;
  db: SchoolsDb;
  here: readonly string[];
  input: Pick<z.output<typeof saveRoomInput>, "classSubjectId" | "roomId" | "teams">;
  personId: string;
  set: RoomSet;
}): Promise<{ isNew: boolean }> {
  const hands = Object.fromEntries(
    asked.flatMap(({ hands: counted, questionId }) => (counted ? [[questionId, counted]] : [])),
  );

  const rules: RoomRules = {
    hands,
    teams: teams
      .map((team) => team.filter((id) => here.includes(id)))
      .filter((team) => team.length > 0),
  };

  const [made] = await db
    .insert(tables.assignments)
    .values({
      classId,
      classSubjectId,
      content: toJson(toContent({ asked, set, was: null })),
      enrollmentIds: [...here],
      givenById: personId,
      id: roomId,
      kind: "quickCheck",
      rules: toJson(rules),
      title: set.title,
    })
    .onConflictDoNothing()
    .returning({ id: tables.assignments.id });

  if (made) {
    return { isNew: true };
  }

  await db.execute(sql`SELECT id FROM assignments WHERE id = ${roomId}::uuid FOR UPDATE`);
  const saved = await db.query.assignments.findFirst({ where: { id: roomId } });

  if (
    saved?.kind !== "quickCheck" ||
    saved.classSubjectId !== classSubjectId ||
    saved.givenById !== personId
  ) {
    return refuse("otherRoom");
  }

  const was = readAssignmentContent({ content: saved.content, kind: "quickCheck" });

  foundRow(
    await db
      .update(tables.assignments)
      .set({
        content: toJson(toContent({ asked, set, was })),
        // What was counted first stands, as an answer does.
        rules: toJson({ ...rules, hands: { ...hands, ...readRoomRules(saved.rules).hands } }),
      })
      .where(eq(tables.assignments.id, roomId))
      .returning({ id: tables.assignments.id }),
  );

  return { isNew: false };
}

/** A test was given with its questions already in it, so asking it only adds what each student said. */
async function openTest({
  asked,
  classSubjectId,
  db,
  testId,
}: {
  asked: Asked;
  classSubjectId: string;
  db: SchoolsDb;
  testId: string;
}): Promise<{ isNew: boolean }> {
  const { content, isGiven, row } = await holdTest(db, testId);
  const known = new Set(content.questions.map(({ id }) => id));

  return isGiven &&
    row.classSubjectId === classSubjectId &&
    asked.every(({ questionId }) => known.has(questionId))
    ? { isNew: false }
    : refuse("otherQuestions");
}

/** One try each for whoever answered. It's done as soon as it's asked, so nobody owes it. */
async function openWorks({
  assignmentId,
  classId,
  db,
  now,
  students,
}: {
  assignmentId: string;
  classId: string;
  db: SchoolsDb;
  now: Date;
  students: readonly { id: string; personId: string }[];
}) {
  if (students.length > 0) {
    await db
      .insert(tables.works)
      .values(
        students.map(({ id, personId }) => ({
          assignmentId,
          classId,
          enrollmentId: id,
          finishedAt: now,
          personId,
          state: "finished" as const,
          variant: FIRST_VERSION,
        })),
      )
      .onConflictDoNothing();
  }

  const works = await db.query.works.findMany({
    columns: { enrollmentId: true, id: true, personId: true, variant: true },
    where: { assignmentId, enrollmentId: { in: students.map(({ id }) => id) } },
  });

  return new Map(works.map(({ enrollmentId, ...work }) => [enrollmentId, work]));
}

/**
 * What a room answered to the questions that are over. A card is whoever had its number in this class that
 * day, so one that isn't in the class, or whose student the attendance says is away, says nothing. Someone who
 * showed no card has no answer, which is never a wrong one. A test with a school's own questions is asked with
 * cards too, so this is in every plan: a set of ours was sealed where the school had our lessons.
 */
export const saveRoom = defineSchoolChange({
  alsoChanges: ["learning", "marks", "results", "work"],
  area: "teaching",
  fromQueue: true,
  input: saveRoomInput,
  isOnPhone: true,
  load: async ({ sealed }) => openRoomSet(sealed),
  name: "saveRoom",
  output: z.object({ questionIds: z.array(z.string()), saved: z.int() }),
  run: async (
    { actor, db, loaded: set, now, school, target },
    { asked, by, classSubjectId, day, roomId, teams },
  ) => {
    const { classId } = target;

    if (!classId || set?.classSubjectId !== classSubjectId) {
      return refuse("otherQuestions");
    }

    if (by !== actor.personId) {
      return refuse("otherPerson");
    }

    if (day > toIsoDay(getSchoolDay({ now, timeZone: school.timeZone }))) {
      return refuse("notYet");
    }

    const date = parseIsoDay(day);

    const inClass = await db.query.enrollments.findMany({
      columns: { id: true, personId: true },
      where: inClassOn({ classId, day: date }),
    });

    const away = await listAway({ classId, day: date, db });
    const present = new Set(inClass.flatMap(({ id }) => (away.has(id) ? [] : [id])));
    const known = new Set(inClass.map(({ id }) => id));

    const choicesOf = new Map(
      listAsked(set).map(({ choices, question }) => [question.id, choices.length]),
    );

    // A teacher who taps someone sees them, whatever the attendance said before. A side with no choice on
    // it is nobody's answer.
    const counted = asked.map(({ answers, ...question }) => ({
      ...question,
      answers: answers.filter(
        ({ choice, enrollmentId, via }) =>
          (via === "tap" ? known : present).has(enrollmentId) &&
          choice < (choicesOf.get(question.questionId) ?? 0),
      ),
    }));

    const answered = new Set(
      counted.flatMap(({ answers }) => answers.map(({ enrollmentId }) => enrollmentId)),
    );

    const { testId } = set;

    const { isNew } = testId
      ? await openTest({ asked: counted, classSubjectId, db, testId })
      : await openCheck({
          asked: counted,
          classId,
          db,
          here: [...new Set([...present, ...answered])],
          input: { classSubjectId, roomId, teams },
          personId: actor.personId,
          set,
        });

    const assignmentId = testId ?? roomId;

    const works = await openWorks({
      assignmentId,
      classId,
      db,
      now,
      students: inClass.filter(({ id }) => answered.has(id)),
    });

    const recorded = await answerQuestions({
      answers: counted.flatMap(({ answers, questionId }) =>
        answers.flatMap(({ at, choice, enrollmentId, id, via }) => {
          const work = works.get(enrollmentId);
          const answeredAt = new Date(at);

          return work
            ? [
                {
                  answer: { selectedIndex: choice },
                  // A phone's clock can run ahead.
                  answeredAt: answeredAt > now ? now : answeredAt,
                  markedById: via === "tap" ? actor.personId : null,
                  questionId,
                  submissionId: id,
                  via,
                  work,
                },
              ]
            : [];
        }),
      ),
      assignmentId,
      db,
      timeZone: school.timeZone,
    });

    const saved = recorded.filter(({ status }) => status !== "refused").length;

    return {
      after: { answers: saved, day, questions: counted.length, title: set.title },
      before: isNew ? null : {},
      output: { questionIds: counted.map(({ questionId }) => questionId), saved },
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
