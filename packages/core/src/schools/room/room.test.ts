import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { beforeEach, describe, expect, it } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { writeSchoolCourse } from "../_test-utils/seeded-lesson";
import { wheelQuestion } from "../_test-utils/wheel-question";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { FIRST_VERSION } from "../work/assignment-content";
import { seeAssignment } from "../work/see-class-work";
import { type ShowOnBoard, showOnBoard } from "./board";
import { openBoard } from "./board-code";
import { followBoard } from "./follow-board";
import { type RoomSet, listAsked, sealRoomSet, toRoomQuestion } from "./room-set";
import { type SaveRoom, saveRoom } from "./save-room";
import { seeRoom } from "./see-room";

const DAY = "2026-09-15";
const AT = "2026-09-15T15:00:00.000Z";

const [ANA, BO, CY, DEE] = [
  ["Ana", "Sol"],
  ["Bo", "Lund"],
  ["Cy", "Okafor"],
  ["Dee", "Haddad"],
] as const;

let school: Awaited<ReturnType<typeof makeOneSchool>>;
let set: RoomSet;
let sealed: string;
let skillId: string;

const makeQuestion = (right: number) => wheelQuestion({ fixedOrder: true, right, skillId });

const questionAt = (place: number) => set.content.questions[place]?.id ?? "";

function card(name: readonly [string, string], choice: number, via: "card" | "tap" = "card") {
  return { at: AT, choice, enrollmentId: school.enrollmentId(name), id: randomUUID(), via };
}

type Asked = SaveRoom["asked"];

function toRoom(asked: Asked, over: Partial<SaveRoom> = {}): SaveRoom {
  return {
    asked,
    by: school.personId(["Paula", "Nadar"]),
    classSubjectId: school.subjectId("6A", "math"),
    day: DAY,
    roomId: randomUUID(),
    sealed,
    teams: [],
    ...over,
  };
}

const ask = (answers: Asked[number]["answers"], place = 0): Asked[number] => ({
  answers,
  hands: null,
  questionId: questionAt(place),
});

function listAnswers(roomId: string) {
  return school.within((client) =>
    client.query.workAnswers.findMany({
      columns: { markedById: true, personId: true, questionKey: true, verdict: true, via: true },
      orderBy: { answeredAt: "asc" },
      where: { assignmentId: roomId },
    }),
  );
}

async function makeRoom() {
  school = await makeOneSchool({
    classes: [
      { grade: "6", name: "6A", students: [ANA, BO, CY], subjects: ["math"] },
      { grade: "6", name: "6B", students: [DEE], subjects: ["math"] },
    ],
  });

  ({ id: skillId } = await skillFixture());
  const questions = [makeQuestion(0), makeQuestion(1)];

  set = {
    classSubjectId: school.subjectId("6A", "math"),
    content: {
      questions,
      versions: {
        [FIRST_VERSION]: questions.map(({ id }) => ({ choices: [0, 1, 2], questionId: id })),
      },
    },
    title: "Things that roll",
  };

  sealed = sealRoomSet(set);
}

describe("a room that answers together", () => {
  beforeEach(makeRoom);

  it("gives each student their own answer once, however often and in whatever pieces it's sent", async () => {
    const first = toRoom([ask([card(ANA, 0), card(BO, 1), card(CY, 0, "tap")])]);

    await expect(changeSchool(saveRoom, first)).resolves.toMatchObject({
      data: { saved: 3 },
      status: "ready",
    });

    await changeSchool(saveRoom, first);
    // Another answer from someone who already answered doesn't move the first one.
    await changeSchool(saveRoom, { ...first, asked: [ask([card(ANA, 2)])] });
    await changeSchool(saveRoom, { ...first, asked: [ask([card(BO, 1)], 1)] });

    const answers = await listAnswers(first.roomId);

    const of = (name: readonly [string, string]) =>
      answers.filter(({ personId }) => personId === school.personId(name));

    expect(answers).toHaveLength(4);
    expect(of(ANA)).toMatchObject([{ markedById: null, verdict: "right", via: "card" }]);

    expect(
      of(BO)
        .map(({ verdict }) => verdict)
        .toSorted(),
    ).toStrictEqual(["right", "wrong"]);

    expect(of(CY)).toMatchObject([
      { markedById: school.personId(["Paula", "Nadar"]), verdict: "right", via: "tap" },
    ]);

    const known = await school.within((client) =>
      client.$count(
        tables.masteries,
        matching.masteries({ personId: school.personId(ANA), skillId }),
      ),
    );

    expect(known).toBe(1);
  });

  it("says nothing for a card of another class, or of someone who's away, unless the teacher taps them", async () => {
    const day = "2026-09-16";

    await school.within(async (client) => {
      const roll = foundRow(
        await client
          .insert(tables.attendanceRolls)
          .values({
            classId: school.classId("6A"),
            day: parseIsoDay(day),
            expected: [ANA, BO, CY].map((name) => school.enrollmentId(name)),
            slot: 1,
            takenAt: new Date(AT),
          })
          .returning(),
      );

      await client
        .insert(tables.attendanceMarks)
        .values(
          [ANA, BO].map((name) => ({
            classId: school.classId("6A"),
            code: "unexcused",
            enrollmentId: school.enrollmentId(name),
            meaning: "unexcused" as const,
            rollId: roll.id,
          })),
        );
    });

    const room = toRoom([ask([card(ANA, 1), card(BO, 0, "tap"), card(CY, 0), card(DEE, 0)])], {
      day,
    });

    await changeSchool(saveRoom, room);
    // A card with a side up that the question has no choice for.
    await changeSchool(saveRoom, { ...room, asked: [ask([card(CY, 3)], 1)] });
    const answers = await listAnswers(room.roomId);

    expect(answers.map(({ personId }) => personId).toSorted()).toStrictEqual(
      [school.personId(BO), school.personId(CY)].toSorted(),
    );
  });

  it("keeps how many hands went up, and nobody's name on them", async () => {
    const room = toRoom([{ answers: [], hands: [2, 1, 0], questionId: questionAt(0) }]);

    await expect(changeSchool(saveRoom, room)).resolves.toMatchObject({ status: "ready" });

    const saved = await school.within((client) =>
      client.query.assignments
        .findFirst({ where: { id: room.roomId }, with: { works: true } })
        .then(foundRow),
    );

    await expect(askSchool(seeAssignment, { assignmentId: room.roomId })).resolves.toMatchObject({
      data: { asked: [{ of: 3, right: 2 }], students: [] },
    });

    expect(saved.rules).toMatchObject({ hands: { [questionAt(0)]: [2, 1, 0] } });
    expect(saved.works).toHaveLength(0);
  });

  it("refuses questions nobody sealed, another teacher's phone and a check that's something else", async () => {
    const asked = [ask([card(ANA, 0)])];

    await expect(
      changeSchool(saveRoom, toRoom(asked, { sealed: JSON.stringify(set) })),
    ).resolves.toMatchObject({ reason: "otherQuestions" });

    await expect(
      changeSchool(saveRoom, toRoom(asked, { by: randomUUID() })),
    ).resolves.toMatchObject({ reason: "otherPerson" });

    await expect(
      changeSchool(saveRoom, toRoom(asked, { classSubjectId: school.subjectId("6B", "math") })),
    ).resolves.toMatchObject({ reason: "otherQuestions" });
  });

  it("offers no cards in a place that has none, and does everywhere else", async () => {
    const see = () => askSchool(seeRoom, { classId: school.classId("6A") });

    await expect(see()).resolves.toMatchObject({ data: { offersCards: false } });

    await db
      .update(tables.schools)
      .set({ place: "BR-SP" })
      .where(eq(tables.schools.id, school.schoolId));

    await expect(see()).resolves.toMatchObject({ data: { offersCards: true } });
  });
});

const classSubjectId = () => school.subjectId("6A", "math");

async function openCode(subject = classSubjectId()) {
  const opened = await changeSchool(openBoard, { classSubjectId: subject });

  if (opened.status !== "ready") {
    throw new Error("The board didn't open");
  }

  return opened.data.code;
}

const show = (shown: ShowOnBoard["shown"], turn: number) =>
  changeSchool(showOnBoard, { answered: 2, classSubjectId: classSubjectId(), of: 3, shown, turn });

const putLesson = (lessonId: string, turn: number) =>
  show({ at: 1, beat: 0, kind: "screen", lessonId, version: 1 }, turn);

describe("a class's board", () => {
  beforeEach(makeRoom);

  it("follows the teacher by its code, and gives no answer away before they show it", async () => {
    const code = await openCode();

    await expect(openCode()).resolves.toBe(code);

    await show(
      { at: 0, kind: "question", length: 5, questionId: questionAt(0), race: null, sealed },
      10,
    );

    const before = await followBoard(code.toLowerCase());

    expect(before?.board).toMatchObject({ answer: null, answered: 2, of: 3 });
    expect(before?.board?.question?.question).toBe("Which one rolls?");

    const said = JSON.stringify(before);

    ["Ana", "Lund", "isCorrect", "It has wheels", "right"].forEach((word) =>
      expect(said).not.toContain(word),
    );

    await show({ answer: { bars: [2, 0, 0], right: 0 }, kind: "answer", race: null }, 12);
    // Sent before the answer, and here after it.
    await show({ kind: "count" }, 11);

    await expect(followBoard(code)).resolves.toMatchObject({
      board: { answer: { bars: [2, 0, 0], right: 0 }, turn: 12 },
    });

    await show({ kind: "nothing" }, 13);
    await show({ kind: "count" }, 12);

    await expect(followBoard(code)).resolves.toMatchObject({ board: null, className: "6A" });
  });

  it("shows a lesson of everyone's, and never one for older readers or one somebody keeps", async () => {
    const [{ first }, older, own] = await Promise.all([
      writeSchoolCourse(),
      playableLessonFixture({ steps: ["explanation"] }),
      playableLessonFixture({
        lesson: { stage: "youngTeens", visibility: "private" },
        steps: ["explanation"],
      }),
    ]);

    const code = await openCode();

    await expect(putLesson(first.lesson.id, 30)).resolves.toMatchObject({ status: "ready" });

    await expect(followBoard(code)).resolves.toMatchObject({
      board: { at: 1, length: 3, question: null, screen: { steps: [{ kind: "check" }] } },
    });

    await expect(putLesson(older.lesson.id, 31)).resolves.toMatchObject({ reason: "notThere" });
    await expect(putLesson(own.lesson.id, 32)).resolves.toMatchObject({ reason: "notThere" });
  });

  it("shows no lesson of ours where the school's plan has none", async () => {
    const { first } = await writeSchoolCourse();

    await expect(putLesson(first.lesson.id, 40)).resolves.toMatchObject({ status: "ready" });

    await db
      .update(tables.subscriptions)
      .set({ plan: "school", status: "active" })
      .where(eq(tables.subscriptions.referenceId, school.schoolId));

    await expect(putLesson(first.lesson.id, 42)).resolves.toMatchObject({ reason: "notThere" });
    await expect(show({ kind: "count" }, 43)).resolves.toMatchObject({ status: "ready" });
  });

  it("opens for a teacher alone, in a space that keeps no records", async () => {
    const alone = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [ANA], subjects: ["math"] }],
      confirmed: false,
    });

    const code = await openCode(alone.subjectId("6A", "math"));

    await expect(followBoard(code)).resolves.toMatchObject({ className: "6A" });
  });

  it("opens only its own class, for that day", async () => {
    const other = await openCode(school.subjectId("6B", "math"));

    await show(
      { at: 0, kind: "question", length: 5, questionId: questionAt(0), race: null, sealed },
      20,
    );

    await expect(followBoard(other)).resolves.toMatchObject({ board: null, className: "6B" });
    await expect(followBoard("ZZZ-ZZZ")).resolves.toBeNull();

    const code = await openCode();

    await school.within((client) =>
      client
        .update(tables.schoolKeys)
        .set({ endsAt: new Date(AT) })
        .where(eq(tables.schoolKeys.kind, "board")),
    );

    await expect(followBoard(code)).resolves.toBeNull();
  });
});

describe("what a card can answer", () => {
  beforeEach(makeRoom);

  it("knows which side is right in the order the room sees", () => {
    const [question] = set.content.questions;

    const shuffled = {
      ...set.content,
      versions: { [FIRST_VERSION]: [{ choices: [2, 0, 1], questionId: question?.id ?? "" }] },
    };

    const [asked] = listAsked({ content: shuffled });

    expect(asked && toRoomQuestion({ ...asked, level: 0 })).toMatchObject({
      options: ["a drum", "a cart", "a kite"],
      right: 1,
    });
  });
});
