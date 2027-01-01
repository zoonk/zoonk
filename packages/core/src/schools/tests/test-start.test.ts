import { tables } from "@zoonk/db";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { beforeEach, describe, expect, it } from "vitest";
import { followCurriculum, makeCurriculum } from "../_test-utils/followed-items";
import { makeOneSchool } from "../_test-utils/one-school";
import { ready } from "../_test-utils/test-school";
import { askSchoolNow, changeSchool } from "../access/run-school-capability";
import { changeSharedLibrary } from "../access/shared-library";
import { askQuestions } from "../library/ask-questions";
import { makeTestDraft } from "./make-test";
import { seeTest } from "./see-test";
import { getTestStarts } from "./test-start";

const CLASS = { grade: "6", name: "6A", students: [["Ava", "Moss"]], subjects: ["math"] } as const;
const ELEVEN = 11;

/** A skill of this topic, with a question of each level. */
async function writeFor(itemId: string): Promise<string> {
  const { id: skillId } = await skillFixture();

  await changeSharedLibrary((client) =>
    client
      .insert(tables.curriculumItemSkills)
      .values({ itemId, linkedBy: "test", share: 1, skillId })
      .returning(),
  );

  await Promise.all(
    [0, 1, 2].map((difficulty) => itemFixture({ difficulty, skillId, stage: "youngTeens" })),
  );

  return skillId;
}

describe("what the year's first test starts with", () => {
  let beforeIds: string[];
  let classSubjectId: string;

  const findFirst = async () => (await ready(getTestStarts({ classSubjectId })))?.first;

  beforeEach(async () => {
    forbidAi();
    const school = await makeOneSchool({ classes: [CLASS] });
    const made = await makeCurriculum({ before: 9, items: 2 });
    ({ beforeIds } = made);
    classSubjectId = await followCurriculum(school, { curriculum: made.curriculum });
  });

  it("offers to make a little of all the year before, and says when it's on its way", async () => {
    // Every third of nine is left out.
    const ids = beforeIds.filter((_, index) => index % 3 < 2);

    const making = await findFirst();

    expect(making).toMatchObject({ age: ELEVEN, count: 18, ids, mayAsk: true, state: "none" });

    await ready(changeSchool(askQuestions, { about: { classSubjectId }, age: ELEVEN, ids }));

    await expect(findFirst()).resolves.toMatchObject({ ids, state: "writing" });
  });

  it("starts where the year does for a class with no year before", async () => {
    const school = await makeOneSchool({ classes: [CLASS] });
    const { curriculum, itemIds } = await makeCurriculum({ items: 12 });
    classSubjectId = await followCurriculum(school, { curriculum });

    await expect(findFirst()).resolves.toMatchObject({ ids: itemIds.slice(0, 6), state: "none" });
  });

  it("starts with what there is once half of it is there", async () => {
    const [first = "", second = "", , fourth = ""] = beforeIds;
    const skillIds = [await writeFor(first), await writeFor(second)];

    await expect(findFirst()).resolves.toMatchObject({ count: 12, state: "none" });

    skillIds.push(await writeFor(fourth));

    await expect(findFirst()).resolves.toBeNull();

    const { assignmentId } = await ready(
      makeTestDraft({ classSubjectId, isFirst: true, title: "What 6A already knows" }),
    );

    const test = await ready(askSchoolNow(seeTest, { assignmentId }));

    expect(test?.questions.map(({ skillId }) => skillId)).toStrictEqual(
      skillIds.flatMap((id) => [id, id, id]),
    );
  });
});
