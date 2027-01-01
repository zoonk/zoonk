import { foundRow } from "@zoonk/db";
import { activityContentFixtures, drawnSort } from "@zoonk/testing/fixtures/activity-contents";
import { lessonSkillFixture } from "@zoonk/testing/fixtures/library-lessons";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { beforeEach, describe, expect, it } from "vitest";
import { asSchool } from "../../_test-utils/school-class";
import { ANA, BO, makeTestSchool, ready } from "../_test-utils/test-school";
import { askSchool } from "../access/run-school-capability";
import { answerAs, finishAs, giveLesson, startAs } from "../work/_test-utils/play-given-lesson";
import { seeClassLearning } from "./see-class-learning";

const DRAWING = "0199d000-0000-7000-8000-0000000000aa";
const { groups, items } = activityContentFixtures.categorize.fields;

describe("who in a class needs a hand", () => {
  beforeEach(forbidAi);

  it("finds the students who put the same thing in the same wrong place of a lesson", async () => {
    const [school, skill, { lesson, steps }] = await Promise.all([
      makeTestSchool(),
      skillFixture(),
      playableLessonFixture({ steps: [{ content: drawnSort(DRAWING), kind: "activity" }] }),
    ]);

    await lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id });

    const classSubjectId = school.subjectId("6A", "math");
    const students = [ANA, BO].map((name) => school.enrollmentId(name));

    const enrollments = await asSchool(school.schoolId, (db) =>
      db.query.enrollments.findMany({ where: { id: { in: students } } }),
    );

    const { classId } = foundRow(enrollments[0]);
    const schoolClass = { classId, classSubjectId, enrollments, schoolId: school.schoolId };

    const given = await giveLesson(schoolClass, { lessonId: lesson.id });
    const last = items.at(-1);
    const wrong = groups.find(({ id }) => id !== last?.groupId);

    const pairs = Object.fromEntries(
      items.map(({ groupId, id }) => [id, id === last?.id ? (wrong?.id ?? "") : groupId]),
    );

    for (const student of [0, 1]) {
      // oxlint-disable-next-line no-await-in-loop -- One student after the other.
      const { work } = await startAs(schoolClass, given, { student });

      // oxlint-disable-next-line no-await-in-loop -- One student after the other.
      await answerAs(schoolClass, {
        answer: { answer: { kind: "assignment", pairs }, kind: "activity" },
        stepId: foundRow(steps[0]).id,
        workId: work.id,
      });

      // oxlint-disable-next-line no-await-in-loop -- One student after the other.
      await finishAs(schoolClass, given, { workId: work.id });
    }

    const stuck = { choice: { picked: wrong?.label }, personIds: { length: 2 }, skillId: skill.id };

    await expect(ready(askSchool(seeClassLearning, { classSubjectId }))).resolves.toMatchObject({
      groups: [{ ...stuck, hasPractice: false }],
    });

    // A question for older readers is no practice for them.
    await itemFixture({ skillId: skill.id });

    await expect(ready(askSchool(seeClassLearning, { classSubjectId }))).resolves.toMatchObject({
      groups: [{ ...stuck, hasPractice: false }],
    });

    await itemFixture({ skillId: skill.id, stage: "youngTeens" });

    await expect(ready(askSchool(seeClassLearning, { classSubjectId }))).resolves.toMatchObject({
      groups: [{ ...stuck, hasPractice: true }],
    });
  });
});
