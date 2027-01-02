import { eq, tables } from "@zoonk/db";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { beforeEach, describe, expect, it } from "vitest";
import { makeCurriculum } from "../_test-utils/followed-items";
import { makeOneSchool } from "../_test-utils/one-school";
import { ready } from "../_test-utils/test-school";
import { makeTown } from "../_test-utils/town";
import { askSchoolNow, changeSchool } from "../access/run-school-capability";
import { changeSharedLibrary } from "../access/shared-library";
import { askRoundQuestions } from "../library/ask-questions";
import { yearRulesSchema } from "../places/year-schema";
import { draftRound } from "./draft-round";
import { addTestsToRound, getRoundTestStart } from "./make-round";
import { seeRound } from "./see-round";

const CLASS = { grade: "6", name: "6A", students: [["Ava", "Moss"]], subjects: ["math"] } as const;
const ELEVEN = 11;

/** The grade's one test, as its office just added it. */
async function addMath(schoolId: string) {
  const { roundId } = await ready(changeSchool(draftRound, { schoolId, title: "First test" }));
  const add = () => ready(addTestsToRound({ gradeKeys: ["6"], roundId, subjectKey: "math" }));
  await add();

  const readTest = async () => (await ready(askSchoolNow(seeRound, { roundId })))?.tests[0];
  return { add, readTest, roundTestId: (await readTest())?.id ?? "" };
}

describe("a test for many classes that nobody has questions for", () => {
  beforeEach(() => forbidAi());

  it("offers its office topics spread over the year, and starts from them once they're there", async () => {
    const school = await makeOneSchool({ classes: [CLASS] });
    const { curriculum, itemIds } = await makeCurriculum({ items: 14 });

    await school.within(async (client) => {
      const [year] = await client.query.schoolYears.findMany({ limit: 1 });
      const rules = yearRulesSchema.parse(year?.rules);

      await client
        .update(tables.schoolYears)
        .set({ rules: { ...rules, curricula: [{ framework: curriculum, subjects: ["math"] }] } })
        .where(eq(tables.schoolYears.id, year?.id ?? ""));
    });

    const { add, readTest, roundTestId } = await addMath(school.schoolId);

    await expect(ready(getRoundTestStart(roundTestId))).resolves.toMatchObject({
      count: 0,
      making: { count: 21, ids: itemIds.filter((_, index) => index % 2 === 0), state: "none" },
    });

    const { id: skillId } = await skillFixture();

    await changeSharedLibrary((client) =>
      client
        .insert(tables.curriculumItemSkills)
        .values({ itemId: itemIds[0] ?? "", linkedBy: "test", share: 1, skillId })
        .returning(),
    );

    await itemFixture({ skillId, stage: "youngTeens" });
    await add();

    await expect(readTest()).resolves.toMatchObject({ id: roundTestId, questions: 1 });

    // One that has questions keeps them.
    await itemFixture({ skillId, stage: "youngTeens" });
    await add();

    await expect(readTest()).resolves.toMatchObject({ questions: 1 });
  });

  it("lets a town's office, which teaches nobody, ask for them", async () => {
    const town = await makeTown();
    await town.signIn();
    const { roundTestId } = await addMath(town.townId);
    const { id } = await skillFixture();

    await expect(
      changeSchool(askRoundQuestions, { about: { roundTestId }, age: ELEVEN, ids: [id] }),
    ).resolves.toMatchObject({ status: "ready" });
  });
});
