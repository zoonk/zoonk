import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { addAnswers } from "../_test-utils/add-answers";
import { makeOneSchool } from "../_test-utils/one-school";
import { type OneSchool, writeColumns } from "../_test-utils/term-marks";
import { ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { takeRecords } from "../data/take-records";
import { seeGrades } from "../marks/see-grades";
import { saveNote, seeNotes } from "../notes/person-notes";
import { seeStudentWork } from "../paths/see-student-work";
import { readSkillLevels } from "../skills/read-skill-levels";
import { joinPeople, splitPeople } from "./join-people";

const AVA = ["Ava", "Moss"] as const;
/** The same child, typed in twice. */
const AVA_M = ["Ava M.", "Moss"] as const;
const BEN = ["Ben", "Ito"] as const;
const WORDS = "Helped a friend read";

describe("a student in two records", () => {
  let school: OneSchool;

  beforeEach(async () => {
    freezeClock(new Date("2026-10-01T15:00:00Z"));

    school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [AVA, AVA_M, BEN], subjects: ["math"] }],
    });
  });

  const both = () => ({ otherId: school.personId(AVA_M), personId: school.personId(AVA) });
  const classSubjectId = () => school.subjectId("6A", "math");

  /** Under the second record: a mark, work with three right answers and a note. Under the first, another mark. */
  async function writeOnBoth() {
    const asked = { className: "6A", subject: "math", termKey: "1" };
    const personId = school.personId(AVA_M);

    await writeColumns(school, [
      { ...asked, marks: [[AVA_M, 80]], title: "Quiz" },
      { ...asked, marks: [[AVA, 100]], title: "Test" },
    ]);

    await school.within((db) =>
      addAnswers(db, {
        answers: "RRR",
        classId: school.classId("6A"),
        classSubjectId: classSubjectId(),
        enrollmentId: school.enrollmentId(AVA_M),
        personId,
        skillId: randomUUID(),
      }),
    );

    await ready(
      changeSchool(saveNote, { familySees: true, kind: "helped", personId, words: WORDS }),
    );
  }

  const readRows = async () => {
    const { students } = await ready(askSchool(seeGrades, { classSubjectId: classSubjectId() }));

    return students.map(({ hasLeft, personId, terms }) => [personId, hasLeft, terms["1"]?.value]);
  };

  const readPage = async () => {
    const { personId } = both();
    const { done } = await ready(askSchool(seeStudentWork, { personId }));
    const { notes } = await ready(askSchool(seeNotes, { personId }));

    const levels = await school.within((db) =>
      readSkillLevels({
        db,
        now: new Date(),
        personIds: [personId],
        school: { timeZone: "America/Chicago" },
        teaches: true,
      }),
    );

    return {
      done: done.length,
      levels: levels.map(({ level }) => level),
      notes: notes.map(({ words }) => words),
    };
  };

  it("has everything of both on one page and one row, and each gets its own back", async () => {
    await writeOnBoth();
    const { otherId, personId } = both();
    const ben = [school.personId(BEN), false, null];

    await ready(changeSchool(joinPeople, both()));

    await expect(readRows()).resolves.toStrictEqual([ben, [personId, false, 90]]);

    await expect(readPage()).resolves.toStrictEqual({ done: 1, levels: ["knows"], notes: [WORDS] });

    // The family's copy has the note too.
    await school.signInAgain();
    const { students } = await ready(takeRecords({ language: "en", whose: { personId } }));

    await expect(Array.fromAsync(students)).resolves.toMatchObject([{ notes: [{ words: WORDS }] }]);

    await ready(changeSchool(splitPeople, both()));

    await expect(readRows()).resolves.toStrictEqual(
      expect.arrayContaining([ben, [personId, false, 100], [otherId, false, 80]]),
    );

    await expect(readPage()).resolves.toStrictEqual({ done: 0, levels: [], notes: [] });
  });
});
