import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { beforeEach, describe, expect, it } from "vitest";
import { endWriting } from "../../library/official-units/writing-rows";
import { followCurriculum, makeCurriculum } from "../_test-utils/followed-items";
import { makeHeardLesson } from "../_test-utils/heard-item";
import { makeOneSchool } from "../_test-utils/one-school";
import { endPlan } from "../_test-utils/plan-end";
import { settleContent } from "../_test-utils/settle-content";
import { ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { changeSharedLibrary } from "../access/shared-library";
import { takeContentWork } from "../content/take-content-work";
import { beginWriting } from "../content/writing-run";
import { askQuestions } from "./ask-questions";
import { getQuestionsMaking } from "./questions-making";

const CLASS = { grade: "6", name: "6A", students: [["Ava", "Moss"]], subjects: ["math"] } as const;

const PAID = {
  endsOn: "2099-12-31",
  people: 300,
  plan: "schoolAndLessons",
  price: {
    amount: 100_000,
    currency: "USD",
    payEveryMonths: null,
    payHow: "check",
    unit: "everyone",
  },
  startsOn: "2020-01-01",
} as const;

const SIX = 6;
const ELEVEN = 11;

type School = Awaited<ReturnType<typeof makeOneSchool>>;

const sets = (itemId: string) =>
  db.query.contentWritings.findMany({ orderBy: { set: "asc" }, where: { itemId } });

/** What the sweep does a minute later, when a school still waits. */
async function sweep({ schoolId }: School) {
  const later = new Date();

  await db
    .update(tables.schoolDues)
    .set({ dueAt: later })
    .where(eq(tables.schoolDues.schoolId, schoolId));

  return takeContentWork(later);
}

describe("questions on a press", () => {
  let itemId: string;
  let school: School;
  let skillId: string;

  const press = (at: School, { age = ELEVEN, id = skillId } = {}) =>
    changeSchool(askQuestions, { about: { schoolId: at.schoolId }, age, ids: [id] });

  const stateOf = async (
    at: School,
    { age = ELEVEN, id = skillId, topicId }: { age?: number; id?: string; topicId?: string } = {},
  ) => {
    const making = await getQuestionsMaking({
      about: { schoolId: at.schoolId },
      age,
      ask: askSchool,
      ids: [id],
      topicId,
    });

    return making?.state;
  };

  const linkSkill = () =>
    changeSharedLibrary((client) =>
      client
        .insert(tables.curriculumItemSkills)
        .values({ itemId, linkedBy: "test", share: 1, skillId })
        .returning(),
    );

  beforeEach(async () => {
    forbidAi();
    await settleContent();
    school = await makeOneSchool({ classes: [CLASS], contract: PAID });
    const { curriculum, itemIds } = await makeCurriculum({ items: 1 });
    [itemId = ""] = itemIds;
    await followCurriculum(school, { curriculum });
    ({ id: skillId } = await skillFixture());
  });

  it("gives two schools that press at once one writing, and each press after it another set", async () => {
    await linkSkill();
    const other = await makeOneSchool({ classes: [CLASS], contract: PAID });

    await ready(press(other));
    await school.signIn();
    await ready(press(school));
    await ready(press(school));

    await expect(stateOf(school)).resolves.toBe("writing");

    await takeContentWork(new Date());
    const [first, ...none] = await sets(skillId);

    expect(none).toStrictEqual([]);
    expect(first).toMatchObject({ questions: 3, set: 1, stage: "youngTeens", state: "writing" });

    await endWriting({ ids: [first?.id ?? ""], state: "written" });
    await Promise.all([sweep(school), sweep(other)]);

    await expect(sets(skillId)).resolves.toHaveLength(1);
    await expect(stateOf(school)).resolves.toBe("none");

    // Somebody wants more, before anything swept what the last press owed.
    await ready(press(school));
    await sweep(school);

    await expect(sets(skillId)).resolves.toMatchObject([
      { set: 1, state: "written" },
      { organizationId: school.schoolId, set: 2, state: "writing" },
    ]);
  });

  it("finds a topic nobody wrote from its skills first, and never writes an exam's code or a school's own words", async () => {
    await ready(press(school, { id: itemId }));
    await sweep(school);

    await expect(
      beginWriting({ itemId, language: "en", stage: "youngTeens" }),
    ).resolves.toMatchObject({ count: 3, kind: "questions", on: { itemId } });

    await expect(press(school, { id: randomUUID() })).resolves.toMatchObject({
      reason: "notThere",
      status: "refused",
    });
  });

  it("goes on saying a topic's first ones are on their way once a skill was found for it", async () => {
    await ready(press(school, { id: itemId }));
    await sweep(school);
    await linkSkill();

    await expect(stateOf(school, { topicId: itemId })).resolves.toBe("writing");
    // Nor has anybody who asks for the skill by itself another set written beside them.
    await expect(stateOf(school)).resolves.toBe("writing");

    await ready(press(school));
    await sweep(school);

    await expect(sets(skillId)).resolves.toStrictEqual([]);
  });

  it("waits for a plan, and says so, where nobody pays", async () => {
    await linkSkill();
    await endPlan([school.schoolId], 1);

    await expect(stateOf(school)).resolves.not.toBe("none");

    await sweep(school);

    await expect(sets(skillId)).resolves.toStrictEqual([]);
  });

  it("has a lesson written before its questions for a child who can't read, and then only what it lacks", async () => {
    await linkSkill();
    await ready(press(school, { age: SIX }));
    await sweep(school);
    const [lessons] = await sets(itemId);

    expect(lessons).toMatchObject({ piece: "lessons", stage: "firstReaders" });
    await expect(sets(skillId)).resolves.toStrictEqual([]);
    await expect(stateOf(school, { age: SIX })).resolves.toBe("writing");

    // Its lesson is there, with two questions of its own.
    await endWriting({ ids: [lessons?.id ?? ""], state: "written" });
    await makeHeardLesson(skillId);

    for (const _ of [1, 2]) {
      // oxlint-disable-next-line no-await-in-loop -- One after the other, as a lesson's are saved.
      await itemFixture({ skillId, stage: "firstReaders" });
    }

    await sweep(school);

    await expect(sets(skillId)).resolves.toMatchObject([
      { piece: "questions", questions: 1, stage: "firstReaders" },
    ]);
  });
});
