import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import sharp from "sharp";
import { beforeEach, describe, expect, it } from "vitest";
import { keepBlobStoreInMemory } from "../../_test-utils/blob-uploads";
import { ANA, BO, DEE, type TestSchool, makeTestSchool, ready } from "../_test-utils/test-school";
import { toOptions } from "../_test-utils/wheel-question";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { getRoom, getTestRoom } from "../room/get-room";
import { saveRoom } from "../room/save-room";
import { readSkillLevels } from "../skills/read-skill-levels";
import { listMyWork } from "../student/list-my-work";
import { storeSheet } from "../work/store-work-file";
import { changeTest } from "./draft-test";
import { giveTest } from "./give-test";
import { rereadSheet, saveSheet } from "./save-sheet";
import { listTestsByNumber } from "./see-pile";
import { seeTest } from "./see-test";
import { swapSheets } from "./swap-sheets";

describe("a test on paper", () => {
  let school: TestSchool;

  beforeEach(async () => {
    forbidAi();
    school = await makeTestSchool();
  });

  it("is nobody's until it's given, and never changes after", async () => {
    const assignmentId = await school.draft();
    const mine = () => school.asStudent(ANA, () => ready(askSchool(listMyWork, {})));

    await expect(mine()).resolves.toMatchObject({ work: [] });

    await ready(changeSchool(giveTest, { assignmentId, when: null }));

    await expect(mine()).resolves.toMatchObject({ work: [{ id: assignmentId }] });

    const before = await school.paperOf(assignmentId);

    await expect(
      changeSchool(changeTest, {
        assignmentId,
        change: { itemId: school.itemIds[0] ?? "", kind: "add" },
      }),
    ).resolves.toMatchObject({ reason: "given", status: "refused" });

    // What's printed reads the same after the bank's own question was rewritten.
    await db
      .update(tables.items)
      .set({ content: { options: toOptions(0), question: "Which one flies?" } })
      .where(eq(tables.items.id, school.itemIds[0] ?? ""));

    await expect(school.paperOf(assignmentId)).resolves.toStrictEqual(before);
  });

  it("counts a sheet once, and gives it to who wrote on it", async () => {
    const assignmentId = await school.give();
    const sheet = await school.fill(assignmentId, ANA, { wrong: [1] });

    await expect(changeSchool(saveSheet, sheet)).resolves.toMatchObject({ data: { isNew: true } });

    // The same page read again, with the marks it's read with this time.
    const again = await school.fill(assignmentId, ANA);

    await expect(changeSchool(saveSheet, again)).resolves.toMatchObject({ data: { isNew: false } });
    await expect(school.scoreOf(assignmentId, ANA)).resolves.toMatchObject({ got: 2, of: 3 });

    await ready(changeSchool(saveSheet, await school.fill(assignmentId, BO)));

    await ready(
      changeSchool(swapSheets, {
        assignmentId,
        fromId: school.enrollmentId(ANA),
        toId: school.enrollmentId(BO),
      }),
    );

    await expect(school.scoreOf(assignmentId, ANA)).resolves.toMatchObject({ got: 3, of: 3 });
    await expect(school.scoreOf(assignmentId, BO)).resolves.toMatchObject({ got: 2, of: 3 });
  });

  it("is in once every page is, and each page goes to whoever has its sheet by then", async () => {
    const assignmentId = await school.give();
    const { answers, ...sheet } = await school.fill(assignmentId, ANA);
    const [firstPage, secondPage] = [answers.slice(0, 2), answers.slice(2)];

    await ready(changeSchool(saveSheet, { ...sheet, answers: firstPage }));

    // Half a sheet is a page that's missing, never a grade.
    await expect(school.scoreOf(assignmentId, ANA)).resolves.toBeNull();

    const number = sheet.sheet;

    const findSheet = async () => {
      const { sheets } = await school.pileOf(assignmentId);
      return sheets.find((one) => one.number === number);
    };

    await expect(findSheet()).resolves.toMatchObject({ rowsRead: [1, 2] });

    await ready(
      changeSchool(swapSheets, {
        assignmentId,
        fromId: school.enrollmentId(ANA),
        toId: school.enrollmentId(BO),
      }),
    );

    // The phone still thinks it's Ana's, whose name is printed on it.
    await ready(changeSchool(saveSheet, { ...sheet, answers: secondPage }));

    await expect(school.scoreOf(assignmentId, BO)).resolves.toMatchObject({ got: 3, of: 3 });

    await expect(findSheet()).resolves.toMatchObject({
      enrollmentId: school.enrollmentId(BO),
      rowsRead: [1, 2, 3],
    });

    // Bo's own sheet is nobody's now, and the one Ana's name is on, read again, gives her nothing.
    const own = await school.fill(assignmentId, BO);
    const { sheets } = await school.pileOf(assignmentId);

    expect(sheets.find((one) => one.number === own.sheet)).toMatchObject({ enrollmentId: null });

    await expect(
      changeSchool(saveSheet, await school.fill(assignmentId, ANA)),
    ).resolves.toMatchObject({ data: { isNew: false } });

    await expect(school.scoreOf(assignmentId, ANA)).resolves.toBeNull();

    await expect(changeSchool(saveSheet, own)).resolves.toMatchObject({
      reason: "otherSheet",
      status: "refused",
    });
  });

  it("puts a row right that a phone read wrong, in the score and in what they know", async () => {
    const assignmentId = await school.give();
    const sheet = await school.fill(assignmentId, ANA, { wrong: [0, 1, 2] });
    await ready(changeSchool(saveSheet, sheet));

    const readLevels = () =>
      school.within((client) =>
        readSkillLevels({
          db: client,
          now: new Date(),
          personIds: [school.personId(ANA)],
          school: { timeZone: "America/Chicago" },
          teaches: true,
        }),
      );

    await expect(readLevels()).resolves.toMatchObject([{ level: "needsHand", right: 0 }]);

    const { layouts } = await school.paperOf(assignmentId);
    const [row] = layouts.A ?? [];

    await ready(
      changeSchool(rereadSheet, {
        assignmentId,
        choice: row?.right ?? null,
        enrollmentId: school.enrollmentId(ANA),
        questionId: row?.questionId ?? "",
      }),
    );

    await expect(school.scoreOf(assignmentId, ANA)).resolves.toMatchObject({ got: 1, of: 3 });
    await expect(readLevels()).resolves.toMatchObject([{ level: "gettingThere", right: 1 }]);
  });

  it("tells two marks on a row from a row left blank, and neither is right", async () => {
    const assignmentId = await school.give();
    const { answers, ...sheet } = await school.fill(assignmentId, ANA);
    const [both, blank, ...others] = answers;

    await ready(
      changeSchool(saveSheet, {
        ...sheet,
        answers: [
          ...(both ? [{ ...both, choice: null, isBoth: true }] : []),
          ...(blank ? [{ ...blank, choice: null }] : []),
          ...others,
        ],
      }),
    );

    await expect(school.scoreOf(assignmentId, ANA)).resolves.toMatchObject({ got: 1, of: 3 });

    const test = await ready(askSchool(seeTest, { assignmentId }));
    const find = (id?: string) => test?.questions.find((question) => question.id === id);

    expect(find(both?.questionId)).toMatchObject({ blanks: 0, of: 1, right: 0 });
    expect(find(blank?.questionId)).toMatchObject({ blanks: 1, of: 1, right: 0 });
  });

  it("keeps what was written on a sheet once, however often a phone sends it, and nothing of one refused", async () => {
    const blobs = keepBlobStoreInMemory();
    const assignmentId = await school.give();
    const sheet = await school.fill(assignmentId, ANA);
    const [first] = sheet.answers;

    const bytes = await sharp({ create: { background: "#fff", channels: 3, height: 9, width: 60 } })
      .webp()
      .toBuffer();

    const pictures = new Map([[first?.questionId ?? "", { bytes, name: "answer.webp" }]]);

    await expect(
      storeSheet({ pictures, sheet: { ...sheet, enrollmentId: school.enrollmentId(DEE) } }),
    ).resolves.toMatchObject({ reason: "notInClass" });

    expect([...blobs.keys()]).toStrictEqual([]);

    await expect(storeSheet({ pictures, sheet })).resolves.toMatchObject({ data: { isNew: true } });

    const [kept] = [...blobs.values()];

    // The same sheet with something else drawn in the box changes nothing.
    const other = await sharp({ create: { background: "#000", channels: 3, height: 9, width: 60 } })
      .webp()
      .toBuffer();

    const redrawn = new Map([[first?.questionId ?? "", { bytes: other, name: "answer.webp" }]]);

    await expect(storeSheet({ pictures: redrawn, sheet })).resolves.toMatchObject({
      data: { isNew: false },
    });

    expect([...blobs.values()]).toStrictEqual([kept]);

    // Read again by another phone, whose own pictures nobody needs.
    const again = await school.fill(assignmentId, ANA);
    await ready(storeSheet({ pictures, sheet: again }));

    const work = await school.within((client) =>
      client.query.works.findFirst({ where: { assignmentId, state: "handedIn" } }).then(foundRow),
    );

    expect([...blobs.keys()]).toStrictEqual(work.fileUrls);
    expect(work.fileUrls).toHaveLength(1);
  });

  it("takes no sheet of another class, another test or a name that isn't in the class", async () => {
    const assignmentId = await school.give();
    const other = await school.give();
    const sheet = await school.fill(assignmentId, ANA);

    await expect(
      changeSchool(saveSheet, { ...sheet, enrollmentId: school.enrollmentId(DEE) }),
    ).resolves.toMatchObject({ reason: "notInClass", status: "refused" });

    await expect(changeSchool(saveSheet, { ...sheet, sheet: 77 })).resolves.toMatchObject({
      reason: "otherTest",
      status: "refused",
    });

    // The phone sees another test's number and says which one it is.
    const { number } = await school.paperOf(other);

    await expect(
      ready(askSchool(listTestsByNumber, { number, schoolId: school.schoolId })),
    ).resolves.toMatchObject({ found: { assignmentId: other, className: "6A" } });
  });
});

describe("a test answered with cards", () => {
  let school: TestSchool;

  const showCard = (name: typeof ANA, choice: number) => ({
    at: "2026-09-15T15:00:00.000Z",
    choice,
    enrollmentId: school.enrollmentId(name),
    id: randomUUID(),
    via: "card" as const,
  });

  beforeEach(async () => {
    forbidAi();
    school = await makeTestSchool();
  });

  it("takes what a room said into the test itself, once, and nothing it never asked", async () => {
    const assignmentId = await school.give([{ kind: "way", way: "cards" }]);
    const room = await ready(getTestRoom(assignmentId));
    const [first, second] = room.set?.questions ?? [];

    const sent = {
      asked: [
        {
          answers: [ANA, BO].map((name, index) =>
            showCard(name, ((first?.right ?? 0) + index) % 4),
          ),
          hands: null,
          questionId: first?.id ?? "",
        },
      ],
      by: room.seenBy,
      classSubjectId: room.classSubjectId,
      day: "2026-09-15",
      roomId: randomUUID(),
      sealed: room.set?.sealed ?? "",
      teams: [],
    };

    await ready(changeSchool(saveRoom, sent));
    await ready(changeSchool(saveRoom, sent));

    await expect(school.scoreOf(assignmentId, ANA)).resolves.toMatchObject({ got: 1, of: 3 });
    await expect(school.scoreOf(assignmentId, BO)).resolves.toMatchObject({ got: 0, of: 3 });

    const checks = await school.within((client) =>
      client.$count(tables.assignments, eq(tables.assignments.kind, "quickCheck")),
    );

    expect(checks).toBe(0);

    const other = await school.give([{ kind: "way", way: "cards" }]);
    const otherRoom = await ready(getTestRoom(other));

    await expect(
      changeSchool(saveRoom, {
        ...sent,
        asked: [{ answers: [], hands: null, questionId: second?.id ?? "" }],
        sealed: otherRoom.set?.sealed ?? "",
      }),
    ).resolves.toMatchObject({ reason: "otherQuestions", status: "refused" });
  });

  it("keeps only a teacher's own questions of a draft, and never screens, once the plan has no lessons", async () => {
    const own = { kind: "written", sample: "", text: "Say what rolls, and why." } as const;

    const assignmentId = await school.draft([
      { kind: "way", way: "screens" },
      { kind: "own", question: own, skillId: null },
    ]);

    const read = () => ready(askSchool(seeTest, { assignmentId }));

    await expect(read()).resolves.toMatchObject({ way: "screens" });

    await db
      .update(tables.subscriptions)
      .set({ plan: "school", status: "active" })
      .where(eq(tables.subscriptions.referenceId, school.schoolId));

    await ready(changeSchool(giveTest, { assignmentId, when: null }));

    await expect(read()).resolves.toMatchObject({
      isGiven: true,
      questions: [{ itemId: null }],
      way: "paper",
    });
  });

  it("is asked in a school without our lessons, where a room of our own questions isn't there", async () => {
    const assignmentId = await school.give([{ kind: "way", way: "cards" }]);

    await db
      .update(tables.subscriptions)
      .set({ plan: "school", status: "active" })
      .where(eq(tables.subscriptions.referenceId, school.schoolId));

    const room = await ready(getTestRoom(assignmentId));
    const [first] = room.set?.questions ?? [];

    await ready(
      changeSchool(saveRoom, {
        asked: [
          { answers: [showCard(ANA, first?.right ?? 0)], hands: null, questionId: first?.id ?? "" },
        ],
        by: room.seenBy,
        classSubjectId: room.classSubjectId,
        day: "2026-09-15",
        roomId: randomUUID(),
        sealed: room.set?.sealed ?? "",
        teams: [],
      }),
    );

    await expect(school.scoreOf(assignmentId, ANA)).resolves.toMatchObject({ got: 1 });

    await expect(
      getRoom({ classId: room.classId, classSubjectId: room.classSubjectId }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});
