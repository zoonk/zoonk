import { randomUUID } from "node:crypto";
import { eq, foundRow, tables } from "@zoonk/db";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { describe, expect, it } from "vitest";
import { mergeSkills } from "../../_test-utils/merge-skills";
import { asSchool, givenWorkFixture, schoolClassFixture } from "../../_test-utils/school-class";
import { type ShownAnswer, answerQuestions } from "./answer-questions";
import { type GivenQuestion, readAssignmentContent } from "./assignment-content";
import { correctQuestion } from "./correct-question";
import { makeVersion } from "./make-version";
import { openWords } from "./own-words";
import { decideAnswer } from "./record-answers";
import { toJson } from "./to-json";

const timeZone = "America/Los_Angeles";

function day(date: number) {
  return new Date(Date.UTC(2026, 9, date, 18));
}

const base = { citation: null, itemId: null, language: "en", picture: null, points: 1, set: null };

function wheelQuestion(skillId: string | null, right = 0): GivenQuestion {
  return {
    ...base,
    content: {
      context: null,
      fixedOrder: false,
      image: null,
      options: ["a cart", "a kite", "a drum"].map((text, index) => ({
        isCorrect: index === right,
        misconception: null,
        reason: "It has wheels.",
        text,
      })),
      question: "Which one rolls?",
      select: 1,
      visual: null,
    },
    format: "multipleChoice",
    id: randomUUID(),
    skillId,
  };
}

function vaporQuestion(skillId: string | null): GivenQuestion {
  return {
    ...base,
    content: {
      acceptedAnswers: ["evaporation"],
      context: null,
      image: null,
      keyPoints: ["names evaporation"],
      question: "What turns a puddle into vapor?",
      sampleAnswer: "Evaporation",
      visual: null,
    },
    format: "typed",
    id: randomUUID(),
    skillId,
  };
}

async function giveQuestions({
  kind = "quickCheck",
  students,
}: { kind?: "practice" | "quickCheck" | "test"; students?: number } = {}) {
  const [skill, schoolClass] = await Promise.all([
    skillFixture(),
    schoolClassFixture({ students }),
  ]);

  const wheel = wheelQuestion(skill.id);
  const vapor = vaporQuestion(skill.id);
  const questions = [wheel, vapor];

  const content = {
    questions,
    versions: Object.fromEntries([
      ["A", makeVersion({ assignmentId: randomUUID(), letter: "A", questions })],
    ]),
  };

  const { assignment, works } = await givenWorkFixture(schoolClass, {
    content: toJson(content),
    kind,
  });

  /** Where a choice stands on the page these students see. */
  const shown = (saved: number) => content.versions.A?.[0]?.choices.indexOf(saved) ?? -1;

  const send = (answers: readonly ShownAnswer[]) =>
    asSchool(schoolClass.schoolId, (db) =>
      answerQuestions({ answers, assignmentId: assignment.id, db, timeZone }),
    );

  const answerOf = (index: number, given: Partial<ShownAnswer> = {}): ShownAnswer => {
    const work = works[index];

    if (!work) {
      throw new Error("Expected the student's work.");
    }

    return {
      answer: { selectedIndex: shown(0) },
      answeredAt: day(1),
      questionId: wheel.id,
      submissionId: randomUUID(),
      via: "card",
      work,
      ...given,
    };
  };

  const known = () =>
    asSchool(schoolClass.schoolId, (db) =>
      db.query.masteries.findMany({ orderBy: { personId: "asc" } }),
    );

  return { answerOf, assignment, known, schoolClass, send, shown, skill, vapor, wheel, works };
}

describe(answerQuestions, () => {
  it("saves a whole class's cards at once, and what each of them knows follows", async () => {
    const { answerOf, known, send, shown } = await giveQuestions({ students: 30 });

    const answers = Array.from({ length: 30 }, (_, index) =>
      answerOf(index, { answer: { selectedIndex: shown(index % 3) } }),
    );

    const recorded = await send(answers);

    expect(recorded.map((item) => item.status === "recorded" && item.answer.verdict)).toStrictEqual(
      answers.map((_, index) => (index % 3 === 0 ? "right" : "wrong")),
    );

    const masteries = await known();

    expect(masteries).toHaveLength(30);
    expect(masteries.every((mastery) => mastery.reps === 1)).toBe(true);
  });

  it("counts an answer once when it's sent twice at the same moment", async () => {
    const { answerOf, known, send } = await giveQuestions();
    const answer = answerOf(0);
    const [first, second] = await Promise.all([send([answer]), send([answer])]);

    expect(new Set([first[0]?.status, second[0]?.status])).toStrictEqual(
      new Set(["recorded", "saved"]),
    );

    await expect(known()).resolves.toMatchObject([{ reps: 1 }]);
  });

  it("refuses another student's submission, and a question that wasn't asked", async () => {
    const { answerOf, known, send } = await giveQuestions({ students: 2 });
    const answer = answerOf(0);
    await send([answer]);

    const [forged, unasked] = await send([
      answerOf(1, { submissionId: answer.submissionId }),
      answerOf(1, { questionId: randomUUID() }),
    ]);

    expect([forged, unasked]).toStrictEqual([{ status: "refused" }, { status: "refused" }]);
    await expect(known()).resolves.toHaveLength(1);
  });

  it("keeps the words code can't check for the teacher, sealed, and counts them once decided", async () => {
    const { answerOf, known, schoolClass, send, vapor } = await giveQuestions();
    const text = "the sun drinks it up";
    const [waiting] = await send([answerOf(0, { answer: { text }, questionId: vapor.id })]);

    if (waiting?.status !== "recorded") {
      throw new Error("Expected the answer to be kept.");
    }

    const { answer } = waiting;

    expect(answer).toMatchObject({ points: null, question: null, verdict: "waiting" });
    expect(JSON.stringify(answer)).not.toContain(text);
    expect(openWords(answer.words ?? "")).toStrictEqual([text]);
    await expect(known()).resolves.toStrictEqual([]);

    const decide = (verdict: "right" | "wrong") =>
      asSchool(schoolClass.schoolId, (db) =>
        decideAnswer({
          answerId: answer.id,
          db,
          markedById: randomUUID(),
          points: verdict === "right" ? 1 : 0,
          timeZone,
          verdict,
        }),
      );

    await decide("right");

    await expect(known()).resolves.toMatchObject([{ lapses: 0, reps: 1 }]);

    const right = await known();

    await decide("wrong");
    const wrong = await known();

    expect(wrong[0]?.stability).toBeLessThan(right[0]?.stability ?? 0);
    expect(wrong[0]?.reps).toBe(1);
  });

  it("remembers the same whatever order the answers arrive in", async () => {
    const { answerOf, known, send, shown } = await giveQuestions({ kind: "practice", students: 2 });

    const days = [day(1), day(3), day(9)].map((answeredAt, index) => ({
      answer: { selectedIndex: shown(index === 1 ? 1 : 0) },
      answeredAt,
      round: index + 1,
    }));

    for (const given of days) {
      // oxlint-disable-next-line no-await-in-loop -- One day comes after the other.
      await send([answerOf(0, given)]);
    }

    for (const given of days.toReversed()) {
      // oxlint-disable-next-line no-await-in-loop -- A phone that was offline sends its oldest day last.
      await send([answerOf(1, given)]);
    }

    const [first, second] = await known();
    const { due, reps, stability, state } = first ?? {};

    expect(reps).toBe(3);
    expect(second).toMatchObject({ due, reps, stability, state });
  });

  it("starts from what a student brought from their last school", async () => {
    const { answerOf, known, schoolClass, send, skill } = await giveQuestions();

    await asSchool(schoolClass.schoolId, (db) =>
      db
        .update(tables.enrollments)
        .set({
          brought: {
            skills: {
              [skill.id]: {
                difficulty: 5,
                due: day(1).toISOString(),
                lapses: 0,
                lastReviewedAt: "2026-09-10T15:00:00.000Z",
                recallDays: 3,
                reps: 4,
                stability: 20,
                state: "solid",
              },
            },
          },
        })
        .where(eq(tables.enrollments.personId, schoolClass.enrollments[0]?.personId ?? "")),
    );

    await send([answerOf(0)]);

    await expect(known()).resolves.toMatchObject([{ recallDays: 4, reps: 5 }]);
  });

  it("counts an answer for the skill its question's skill became", async () => {
    const { answerOf, known, send, skill } = await giveQuestions();
    const survivor = await skillFixture();
    await mergeSkills({ duplicateId: skill.id, survivorId: survivor.id });
    await send([answerOf(0)]);

    await expect(known()).resolves.toMatchObject([{ skillId: survivor.id }]);
  });
});

describe(correctQuestion, () => {
  it("grades everyone again by the right key, and keeps the question each of them saw", async () => {
    const { answerOf, assignment, known, schoolClass, send, shown, wheel } = await giveQuestions({
      kind: "test",
      students: 3,
    });

    await send([
      answerOf(0),
      answerOf(1, { answer: { selectedIndex: shown(1) } }),
      answerOf(2, { answer: { selectedIndex: shown(2) } }),
    ]);

    const corrected = {
      ...wheelQuestion(wheel.skillId, 1),
      everyoneGetsPoints: true as const,
      id: wheel.id,
    };

    await asSchool(schoolClass.schoolId, (db) =>
      correctQuestion({ assignmentId: assignment.id, db, question: corrected, timeZone }),
    );

    const { answers, content } = await asSchool(schoolClass.schoolId, async (db) => ({
      answers: await db.query.workAnswers.findMany({ orderBy: { points: "asc" } }),
      content: foundRow(await db.query.assignments.findFirst({ where: { id: assignment.id } })),
    }));

    expect(answers.map((answer) => answer.verdict).toSorted()).toStrictEqual([
      "right",
      "wrong",
      "wrong",
    ]);

    expect(answers.map((answer) => answer.points)).toStrictEqual([1, 1, 1]);
    expect(answers.map((answer) => answer.question)).toStrictEqual([wheel, wheel, wheel]);

    expect(
      readAssignmentContent({ content: content.content, kind: "test" }).questions[0],
    ).toStrictEqual(corrected);

    // A miss on a test about something never taught isn't something they forgot.
    const masteries = await known();

    expect(masteries.reduce((sum, mastery) => sum + mastery.reps, 0)).toBe(1);

    await send([answerOf(0, { round: 2 })]);

    const late = await asSchool(schoolClass.schoolId, (db) =>
      db.query.workAnswers.findFirst({ where: { round: 2 } }).then(foundRow),
    );

    expect(late).toMatchObject({ points: 1, question: null, verdict: "wrong" });
  });
});
