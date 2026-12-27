import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { asc, eq, tables } from "@zoonk/db";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { describe, expect, it } from "vitest";
import { asSchool, givenWorkFixture, schoolClassFixture } from "../../_test-utils/school-class";
import { wheelQuestion } from "../_test-utils/wheel-question";
import { type ShownAnswer, answerQuestions } from "../work/answer-questions";
import { FIRST_VERSION } from "../work/assignment-content";
import { correctQuestion } from "../work/correct-question";
import { toJson } from "../work/to-json";
import { oweTallies } from "./owe-tallies";
import { oweAllTallies, tallyResults } from "./tally-results";

const timeZone = "America/Los_Angeles";
const HOLD_MS = 200;
const DAY = 86_400_000;
const RIGHT = 0;
const WRONG = 1;

/** The last evening of October there is already November in UTC. */
const OCTOBER = new Date("2026-11-01T02:00:00Z");
const NOVEMBER = new Date("2026-11-12T18:00:00Z");

async function giveClass() {
  const [skill, schoolClass] = [await skillFixture(), await schoolClassFixture({ students: 3 })];
  const { classSubjectId, schoolId } = schoolClass;

  const give = async (more: Partial<typeof tables.assignments.$inferInsert> = {}) => {
    const questions = [
      wheelQuestion({ skillId: skill.id }),
      wheelQuestion({ skillId: null }),
    ] as const;

    const order = questions.map(({ id }) => ({ choices: [0, 1, 2], questionId: id }));

    const { assignment, works } = await givenWorkFixture(schoolClass, {
      content: toJson({ questions, versions: { [FIRST_VERSION]: order } }),
      createdAt: OCTOBER,
      kind: "test",
      ...more,
    });

    const answersOf = (question: 0 | 1, picks: readonly number[], answeredAt = NOVEMBER) =>
      works.flatMap((work, index): ShownAnswer[] => {
        const selectedIndex = picks[index];

        return selectedIndex === undefined
          ? []
          : [
              {
                answer: { selectedIndex },
                answeredAt,
                questionId: questions[question].id,
                submissionId: randomUUID(),
                via: "card",
                work,
              },
            ];
      });

    const send = (answers: readonly ShownAnswer[]) =>
      asSchool(schoolId, (db) =>
        answerQuestions({ answers, assignmentId: assignment.id, db, timeZone }),
      );

    return { answersOf, assignment, questions, send };
  };

  const listOwed = () =>
    asSchool(schoolId, (db) =>
      db.query.schoolDues.findMany({ columns: { rowId: true }, where: { kind: "tallyResults" } }),
    );

  const tally = () => tallyResults({ rowIds: [classSubjectId], schoolId });

  const listTallies = async () => {
    const rows = await asSchool(schoolId, (db) =>
      db.query.resultTallies.findMany({
        orderBy: (row) => [asc(row.about), asc(row.aboutKey), asc(row.month)],
      }),
    );

    return rows.map(({ about, aboutKey, asked, month, right, roundTestId, students }) => ({
      about,
      aboutKey,
      asked,
      month: month?.toISOString().slice(0, "YYYY-MM-DD".length) ?? null,
      right,
      roundTestId,
      students,
    }));
  };

  return { give, listOwed, listTallies, schoolClass, skill, tally };
}

describe(tallyResults, () => {
  it("counts a class that answers together once, by the school's own month", async () => {
    const { give, listOwed, listTallies, schoolClass, skill, tally } = await giveClass();
    const { answersOf, send } = await give();

    await send(answersOf(0, [RIGHT], OCTOBER));
    await send(answersOf(0, [RIGHT, RIGHT, WRONG]));
    await send(answersOf(1, [WRONG]));

    await expect(listOwed()).resolves.toStrictEqual([{ rowId: schoolClass.classSubjectId }]);

    await tally();

    const everyday = { roundTestId: null };

    await expect(listTallies()).resolves.toStrictEqual([
      {
        ...everyday,
        about: "whole",
        aboutKey: "",
        asked: 1,
        month: "2026-10-01",
        right: 1,
        students: 1,
      },
      {
        ...everyday,
        about: "whole",
        aboutKey: "",
        asked: 3,
        month: "2026-11-01",
        right: 1,
        students: 3,
      },
      {
        ...everyday,
        about: "skill",
        aboutKey: skill.id,
        asked: 1,
        month: "2026-10-01",
        right: 1,
        students: 1,
      },
      {
        ...everyday,
        about: "skill",
        aboutKey: skill.id,
        asked: 2,
        month: "2026-11-01",
        right: 1,
        students: 2,
      },
    ]);

    await expect(listOwed()).resolves.toStrictEqual([]);
  });

  it("never loses an answer that's being saved while it counts", async () => {
    const { give, listOwed, listTallies, schoolClass, tally } = await giveClass();
    const { answersOf, assignment, send } = await give();
    await send(answersOf(0, [RIGHT]));

    const late = asSchool(schoolClass.schoolId, async (db) => {
      const answers = answersOf(1, [RIGHT]);
      await answerQuestions({ answers, assignmentId: assignment.id, db, timeZone });
      await setTimeout(HOLD_MS);
    });

    await setTimeout(HOLD_MS / 2);
    await Promise.all([late, tally()]);

    if ((await listOwed()).length > 0) {
      await tally();
    }

    await expect(listTallies()).resolves.toContainEqual(
      expect.objectContaining({ about: "whole", asked: 2 }),
    );
  });

  it("keeps a test many classes take apart from every day, question by question", async () => {
    const { give, listTallies, skill, tally } = await giveClass();
    const roundTestId = randomUUID();
    const { answersOf, questions, send } = await give({ roundTestId });
    const everyday = await give();

    await send([...answersOf(0, [RIGHT, WRONG]), ...answersOf(1, [RIGHT, RIGHT])]);
    await everyday.send(everyday.answersOf(1, [WRONG]));
    await tally();

    const ofRound = { month: null, roundTestId, students: 2 };
    const tallies = await listTallies();

    expect(tallies).toHaveLength(5);

    expect(tallies).toStrictEqual(
      expect.arrayContaining([
        { ...ofRound, about: "whole", aboutKey: "", asked: 4, right: 3 },
        { ...ofRound, about: "skill", aboutKey: skill.id, asked: 2, right: 1 },
        { ...ofRound, about: "question", aboutKey: questions[0].id, asked: 2, right: 1 },
        { ...ofRound, about: "question", aboutKey: questions[1].id, asked: 2, right: 2 },
        expect.objectContaining({ about: "whole", asked: 1, month: "2026-11-01", right: 0 }),
      ]),
    );
  });

  it("counts a test many classes take in the grade it was given to, whatever a student's is now", async () => {
    const { give, listTallies, schoolClass, tally } = await giveClass();
    const { answersOf, send } = await give({ gradeKey: "6", roundTestId: randomUUID() });
    await send(answersOf(0, [RIGHT, RIGHT, WRONG]));

    await asSchool(schoolClass.schoolId, async (db) => {
      const student = await db.query.enrollments.findFirst();

      await db
        .update(tables.enrollments)
        .set({ gradeKey: "7" })
        .where(eq(tables.enrollments.id, student?.id ?? ""));
    });

    await tally();

    await expect(listTallies()).resolves.toContainEqual(
      expect.objectContaining({ about: "whole", asked: 3, right: 2, students: 3 }),
    );
  });

  it("says nothing of a class's own test over several days before it closes", async () => {
    const { give, listTallies, schoolClass, tally } = await giveClass();
    const dueAt = new Date(Date.now() + DAY);
    const { answersOf, assignment, send } = await give({ dueAt, rules: { isOverDays: true } });
    await send(answersOf(0, [RIGHT, RIGHT, WRONG]));
    await tally();

    await expect(listTallies()).resolves.toStrictEqual([]);

    await asSchool(schoolClass.schoolId, async (db) => {
      await db
        .update(tables.assignments)
        .set({ dueAt: new Date(Date.now() - DAY) })
        .where(eq(tables.assignments.id, assignment.id));

      await oweTallies(db, { assignmentIds: [assignment.id] });
    });

    await tally();

    await expect(listTallies()).resolves.toContainEqual(
      expect.objectContaining({ about: "whole", asked: 3, right: 2 }),
    );
  });

  it("follows a key that was put right, and leaves out one that waits for a person", async () => {
    const { give, listTallies, schoolClass, tally } = await giveClass();
    const { answersOf, assignment, questions, send } = await give();
    const [first, second] = questions;

    await send([...answersOf(0, [WRONG, WRONG]), ...answersOf(1, [RIGHT, RIGHT, RIGHT])]);
    await tally();

    await asSchool(schoolClass.schoolId, async (db) => {
      await correctQuestion({
        assignmentId: assignment.id,
        db,
        question: { ...wheelQuestion({ right: WRONG, skillId: first.skillId }), id: first.id },
        timeZone,
      });

      const found = [{ at: NOVEMBER.toISOString(), questionId: second.id, right: 1 }];

      await db
        .update(tables.assignments)
        .set({ rules: { found } })
        .where(eq(tables.assignments.id, assignment.id));
    });

    await tally();

    await expect(listTallies()).resolves.toContainEqual(
      expect.objectContaining({ about: "whole", asked: 2, right: 2, students: 2 }),
    );
  });

  it("is right again by morning when a change forgot to say so", async () => {
    const { give, listOwed, listTallies, schoolClass, tally } = await giveClass();
    const { answersOf, send } = await give();
    const { classSubjectId, schoolId } = schoolClass;

    await send(answersOf(0, [RIGHT]));
    await tally();

    await asSchool(schoolId, async (db) => {
      await db.delete(tables.workAnswers).where(eq(tables.workAnswers.schoolId, schoolId));
    });

    await oweAllTallies({ now: new Date(), schoolIds: [schoolId] });

    await expect(listOwed()).resolves.toStrictEqual([{ rowId: classSubjectId }]);

    await tally();

    await expect(listTallies()).resolves.toStrictEqual([]);
  });
});
