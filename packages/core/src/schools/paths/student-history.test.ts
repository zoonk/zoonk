import { randomUUID } from "node:crypto";
import { type Assignment, type Work, tables } from "@zoonk/db";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it } from "vitest";
import { ANA, type TestSchool, makeTestSchool, ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { saveSheet } from "../tests/save-sheet";
import { seeStudentWork } from "./see-student-work";

const MOST_SHOWN = 60;

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * MS_PER_MINUTE);

type Try = Partial<
  Pick<Work, "decision" | "endsAt" | "finishedAt" | "place" | "state" | "updatedAt">
> & {
  /** In the order they said them: R is right, and ? waits for the teacher. */
  answers?: string;
};

type Given = Partial<Pick<Assignment, "kind" | "title">> & { tries: Try[] };

/** Work of Ana's as its rows are once she did it, each with her tries in order. */
function giveAll(school: TestSchool, given: readonly Given[]) {
  const classId = school.classId("6A");
  const personId = school.personId(ANA);
  const rows = given.map((one) => ({ ...one, id: randomUUID() }));

  const works = rows.flatMap(({ id: assignmentId, tries }) =>
    tries.map(({ answers = "", ...own }, index) => ({
      answers,
      row: {
        ...own,
        assignmentId,
        classId,
        enrollmentId: school.enrollmentId(ANA),
        id: randomUUID(),
        personId,
        startedAt: minutesAgo(600),
        try: index + 1,
      },
    })),
  );

  return school.within(async (db) => {
    await db
      .insert(tables.assignments)
      .values(
        rows.map(({ id, kind = "practice", title }) => ({
          classId,
          classSubjectId: school.subjectId("6A", "math"),
          givenById: randomUUID(),
          id,
          kind,
          title,
        })),
      );

    await db.insert(tables.works).values(works.map(({ row }) => row));

    await db
      .insert(tables.workAnswers)
      .values(
        works.flatMap(({ answers, row: { assignmentId, id: workId } }) =>
          Array.from(answers, (said) => ({
            answeredAt: minutesAgo(500),
            assignmentId,
            personId,
            questionKey: randomUUID(),
            submissionId: randomUUID(),
            verdict: said === "?" ? ("waiting" as const) : ("right" as const),
            via: "screen" as const,
            workId,
          })),
        ),
      );
  });
}

describe("what a student did", () => {
  beforeEach(() => {
    forbidAi();
  });

  it("is out of what their own shorter sheet asked", async () => {
    const school = await makeTestSchool();
    const enrollmentId = school.enrollmentId(ANA);
    const personId = school.personId(ANA);

    const assignmentId = await school.give([
      { enrollmentId, isLarge: false, isShort: true, kind: "fit" },
    ]);

    await ready(changeSchool(saveSheet, await school.fill(assignmentId, ANA)));

    await expect(ready(askSchool(seeStudentWork, { personId }))).resolves.toMatchObject({
      done: [{ assignmentId, marks: { of: 2, right: 2 } }],
    });
  });

  it("is the newest they ended, by the try that counts", async () => {
    const school = await makeTestSchool();
    const personId = school.personId(ANA);
    const again = { again: true, byId: randomUUID() };

    const ended = (minutes: number) =>
      ({ finishedAt: minutesAgo(minutes), state: "finished" }) as const;

    const ranOut = {
      endsAt: minutesAgo(5),
      place: { seenAt: minutesAgo(40).toISOString() },
      updatedAt: minutesAgo(8),
    };

    await giveAll(school, [
      { kind: "test", title: "left, and its time ran out", tries: [ranOut] },
      { kind: "test", title: "still taking it", tries: [{ endsAt: minutesAgo(-30) }] },
      { kind: "test", title: "on a second try", tries: [ended(10), {}] },
      { title: "going over it alone", tries: [{ ...ended(11), answers: "R" }, { answers: "R" }] },
      { title: "asked for again", tries: [{ ...ended(12), decision: again }] },
      { title: "asked for again, begun", tries: [{ ...ended(13), decision: again }, {}] },
      { title: "done again", tries: [{ ...ended(70), decision: again }, ended(14)] },
      {
        kind: "file",
        title: "handed in",
        tries: [{ finishedAt: minutesAgo(15), state: "handedIn" }],
      },
      { title: "waits for the teacher", tries: [{ answers: "R?", updatedAt: minutesAgo(9) }] },
      { title: "just begun", tries: [{}] },
      ...Array.from({ length: MOST_SHOWN }, (_, index) => ({
        title: `practice ${index}`,
        tries: [{ ...ended(100 + index), answers: "RR" }],
      })),
    ]);

    const { done } = await ready(askSchool(seeStudentWork, { personId }));

    expect(done.map(({ title }) => title)).toStrictEqual([
      "left, and its time ran out",
      "waits for the teacher",
      "going over it alone",
      "done again",
      "handed in",
      ...Array.from({ length: MOST_SHOWN - 5 }, (_, index) => `practice ${index}`),
    ]);
  });
});
