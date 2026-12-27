import { randomUUID } from "node:crypto";
import { eq, tables } from "@zoonk/db";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import sharp from "sharp";
import { beforeEach, describe, expect, it } from "vitest";
import { keepBlobStoreInMemory } from "../../_test-utils/blob-uploads";
import { ANA, BO, CY, type TestSchool, makeTestSchool, ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { dropLateChange, keepLateChange, seeLateChanges } from "../late/late-changes";
import { getTestRoom } from "../room/get-room";
import { seeTestToTake } from "../tests/own-test";
import { startTest } from "../tests/take-test";
import { type SentFile } from "./define-school-task";
import { findPhoneOperation, needsKey, runPhoneOperation } from "./run-phone-operation";

type Late = { files?: readonly SentFile[]; key?: string; name: string; sent: unknown };

async function send({ files = [], key, name, sent }: Late) {
  const operation = findPhoneOperation(name);

  if (!operation) {
    throw new Error(`A phone can't ask for ${name}`);
  }

  return runPhoneOperation({ files, key, operation, sent });
}

/** Twice at once and once more later, as a phone that never heard back does. */
async function sendAgainAndAgain(late: Late) {
  const together = await Promise.all([send(late), send(late)]);
  return [...together, await send(late)];
}

/** What a phone keeps until there's a signal, sent more than once, late, and by somebody who isn't here anymore. */
describe("what a phone sends late", () => {
  let school: TestSchool;

  beforeEach(async () => {
    forbidAi();
    school = await makeTestSchool();
  });

  const countAnswers = (assignmentId: string) =>
    school.within((db) =>
      db.$count(tables.workAnswers, eq(tables.workAnswers.assignmentId, assignmentId)),
    );

  /** The principal is who sends here, and somebody else is principal by now. */
  const leave = () =>
    school.within((db) =>
      db
        .update(tables.schoolRoles)
        .set({ endsAt: new Date(Date.now() - 1000) })
        .where(eq(tables.schoolRoles.personId, school.personId(["Paula", "Nadar"]))),
    );

  it("always says which change it is", () => {
    const keyed = ["saveRoom", "sendTestSheet", "takeAttendance"].map((name) => {
      const operation = findPhoneOperation(name);
      return operation && needsKey(operation);
    });

    expect(keyed).toStrictEqual([true, true, true]);
  });

  it("counts what a class answered once", async () => {
    const assignmentId = await school.give([{ kind: "way", way: "cards" }]);
    const room = await ready(getTestRoom(assignmentId));
    const [question] = room.set?.questions ?? [];

    const late = {
      key: randomUUID(),
      name: "saveRoom",
      needsLessons: true,
      sent: {
        asked: [
          {
            answers: [ANA, BO].map((name) => ({
              at: new Date().toISOString(),
              choice: 0,
              enrollmentId: school.enrollmentId(name),
              id: randomUUID(),
              via: "card",
            })),
            hands: null,
            questionId: question?.id,
          },
        ],
        by: room.seenBy,
        classSubjectId: school.subjectId("6A", "math"),
        day: getIsoDay({ now: new Date(), timeZone: "America/Chicago" }),
        roomId: randomUUID(),
        sealed: room.set?.sealed,
        teams: [],
      },
    };

    const answers = await sendAgainAndAgain(late);
    const [first] = answers;

    expect(first).toMatchObject({ data: { saved: 2 }, status: "ready" });
    expect(answers).toStrictEqual([first, first, first]);
    await expect(countAnswers(assignmentId)).resolves.toBe(2);

    await leave();

    await expect(sendAgainAndAgain({ ...late, key: randomUUID() })).resolves.toStrictEqual([
      { status: "held" },
      { status: "held" },
      { status: "held" },
    ]);
  });

  it("fills the office's list only so far", async () => {
    const personId = school.personId(["Paula", "Nadar"]);

    const late = {
      key: randomUUID(),
      name: "takeAttendance",
      sent: {
        by: personId,
        classId: school.classId("6A"),
        classSubjectId: null,
        day: getIsoDay({ now: new Date(), timeZone: "America/Chicago" }),
        marks: [],
        seen: { marks: [], revision: 0, students: [] },
        slot: 1,
        takenAt: new Date().toISOString(),
      },
    };

    await leave();

    await expect(send(late)).resolves.toStrictEqual({ status: "held" });

    await school.within((db) =>
      db
        .insert(tables.schoolReceipts)
        .values(
          Array.from({ length: 500 }, () => ({
            capability: "takeAttendance",
            digest: "",
            key: randomUUID(),
            outcome: "held" as const,
            personId,
          })),
        ),
    );

    await expect(send({ ...late, key: randomUUID() })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("keeps a sheet and what was written on it once, and waits for the office after its teacher left", async () => {
    const blobs = keepBlobStoreInMemory();
    const assignmentId = await school.give();
    const sheet = await school.fill(assignmentId, ANA);

    const bytes = await sharp({ create: { background: "#fff", channels: 3, height: 9, width: 60 } })
      .webp()
      .toBuffer();

    const files = [{ bytes, name: sheet.answers[0]?.questionId ?? "", type: "image/webp" }];
    const late = { files, key: randomUUID(), name: "sendTestSheet", sent: sheet };
    const answers = await sendAgainAndAgain(late);

    expect(answers).toStrictEqual([
      { data: { isNew: true }, status: "ready" },
      { data: { isNew: true }, status: "ready" },
      { data: { isNew: true }, status: "ready" },
    ]);

    expect(blobs.size).toBe(1);
    await expect(countAnswers(assignmentId)).resolves.toBe(3);

    const other = await school.fill(assignmentId, BO);
    const third = await school.fill(assignmentId, CY);
    await leave();

    await expect(
      sendAgainAndAgain({ ...late, key: randomUUID(), sent: other }),
    ).resolves.toStrictEqual([{ status: "held" }, { status: "held" }, { status: "held" }]);

    await expect(countAnswers(assignmentId)).resolves.toBe(3);
    expect(blobs.size).toBe(2);

    await send({ ...late, key: randomUUID(), sent: third });

    // Whoever is principal now keeps one and throws the other away.
    await school.within((db) =>
      db
        .update(tables.schoolRoles)
        .set({ endsAt: null })
        .where(eq(tables.schoolRoles.personId, school.personId(["Paula", "Nadar"]))),
    );

    const { schoolId } = school;
    const waiting = await ready(askSchool(seeLateChanges, { schoolId }));
    const [kept, dropped] = waiting.map(({ id }) => id);

    await ready(changeSchool(keepLateChange, { id: kept ?? "", schoolId }));
    await ready(changeSchool(dropLateChange, { id: dropped ?? "", schoolId }));

    const works = await school.within((db) => db.query.works.findMany({ where: { assignmentId } }));

    expect([...blobs.keys()].toSorted()).toStrictEqual(
      works.flatMap(({ fileUrls }) => fileUrls).toSorted(),
    );

    await expect(countAnswers(assignmentId)).resolves.toBe(6);
    expect(blobs.size).toBe(2);
  });

  it("saves a student's own test answer once, and nobody's once they've left", async () => {
    const assignmentId = await school.give([{ kind: "way", way: "screens" }]);

    await school.asStudent(ANA, async () => {
      const { workId } = await ready(changeSchool(startTest, { assignmentId }));
      const { open } = await ready(askSchool(seeTestToTake, { assignmentId }));

      const late = {
        key: randomUUID(),
        name: "answerTest",
        needsLessons: true,
        sent: {
          answer: { selectedIndex: 0 },
          at: new Date().toISOString(),
          durationMs: 5000,
          questionId: open?.questions[0]?.questionId,
          submissionId: randomUUID(),
          workId,
        },
      };

      const answers = await sendAgainAndAgain(late);

      expect(answers.map(({ status }) => status)).toStrictEqual(["ready", "ready", "ready"]);
      await expect(countAnswers(assignmentId)).resolves.toBe(1);

      await school.within((db) =>
        db
          .update(tables.enrollments)
          .set({ endsOn: new Date("2026-01-01") })
          .where(eq(tables.enrollments.personId, school.personId(ANA))),
      );

      const after = await send({ ...late, key: randomUUID() });

      expect(["notFound", "signedOut"]).toContain(after.status);
    });
  });
});
