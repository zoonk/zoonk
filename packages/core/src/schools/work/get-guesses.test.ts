import { tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { addIsoDays, parseIsoDay } from "@zoonk/utils/calendar-day";
import { describe, expect, it } from "vitest";
import { followCurriculum, makeCurriculum } from "../_test-utils/followed-items";
import { toMathTeacher } from "../_test-utils/math-teacher";
import { signInToSchool } from "../_test-utils/sign-in";
import { makeTestSchool, ready } from "../_test-utils/test-school";
import { changeSchool } from "../access/run-school-capability";
import { changeSharedLibrary } from "../access/shared-library";
import { getGuesses } from "./get-guesses";
import { getToGive } from "./get-to-give";
import { giveWork } from "./give-work";

/** A class of math that finished a topic with questions about it, `daysAgo`, and its teacher signed in. */
async function teachTopic({ daysAgo }: { daysAgo: number }) {
  const teacher = await userFixture({ name: "Grace Lin" });
  const school = await makeTestSchool({ staff: [toMathTeacher(teacher.email)] });
  const { curriculum, itemIds } = await makeCurriculum({ items: 2 });
  const classSubjectId = await followCurriculum(school, { curriculum });
  const [itemId = ""] = itemIds;

  await signInToSchool(teacher);

  const { today } = await ready(getToGive({ classSubjectId })).then(
    (seen) => seen ?? { today: "" },
  );

  await school.within((db) =>
    db
      .insert(tables.classSessions)
      .values({
        classSubjectId,
        day: parseIsoDay(addIsoDays({ day: today, days: -daysAgo })),
        itemIds: [itemId],
        state: "taught",
        taughtItemIds: [itemId],
      })
      .returning(),
  );

  await changeSharedLibrary((db) =>
    db
      .insert(tables.curriculumItemSkills)
      .values({ itemId, linkedBy: "test", share: 1, skillId: school.skillId })
      .returning(),
  );

  return { classSubjectId, skillId: school.skillId };
}

describe("what giving a class something opens on", () => {
  it("is practice on what was just taught, until the class has it", async () => {
    forbidAi();
    const { classSubjectId, skillId } = await teachTopic({ daysAgo: 0 });

    await expect(getGuesses({ classSubjectId })).resolves.toStrictEqual([
      { because: "taught", kind: "practice", personIds: [], skillId },
    ]);

    const { what } = (await ready(getToGive({ classSubjectId, skillId }))) ?? {};

    await ready(
      changeSchool(giveWork, {
        classSubjectId,
        dueOn: null,
        enrollmentIds: [],
        work: {
          itemIds: what?.kind === "practice" ? what.questions.map(({ itemId }) => itemId) : [],
          kind: "practice",
          skillId,
        },
      }),
    );

    await expect(getGuesses({ classSubjectId })).resolves.toStrictEqual([]);
  });

  it("forgets what was taught weeks ago", async () => {
    forbidAi();
    const { classSubjectId } = await teachTopic({ daysAgo: 15 });

    await expect(getGuesses({ classSubjectId })).resolves.toStrictEqual([]);
  });
});
