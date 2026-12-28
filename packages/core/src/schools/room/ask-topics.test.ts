import { tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { describe, expect, it } from "vitest";
import { followCurriculum, makeCurriculum } from "../_test-utils/followed-items";
import { toMathTeacher } from "../_test-utils/math-teacher";
import { signInToSchool } from "../_test-utils/sign-in";
import { makeTestSchool, ready } from "../_test-utils/test-school";
import { changeSharedLibrary } from "../access/shared-library";
import { getRoom } from "./get-room";

const YESTERDAY = new Date("2026-09-08T00:00:00.000Z");

describe("asking a class nobody gave a course", () => {
  it("asks about its own official topics, from the one it had last", async () => {
    forbidAi();
    const teacher = await userFixture({ name: "Grace Lin" });
    const school = await makeTestSchool({ staff: [toMathTeacher(teacher.email)] });
    const { curriculum, itemIds } = await makeCurriculum({ items: 3 });
    const classSubjectId = await followCurriculum(school, { curriculum });
    const [first = "", second = "", third = ""] = itemIds;

    await signInToSchool(teacher);
    const open = () => ready(getRoom({ classId: school.classId("6A"), classSubjectId }));

    await school.within((db) =>
      db
        .insert(tables.classSessions)
        .values({
          classSubjectId,
          day: YESTERDAY,
          itemIds: [second],
          state: "taught",
          taughtItemIds: [second],
        })
        .returning(),
    );

    // With no question yet about any of them, each is a lesson to have written.
    await expect(open()).resolves.toMatchObject({
      set: null,
      topics: [{ id: second }, { id: third }, { id: first }],
    });

    await changeSharedLibrary((db) =>
      db
        .insert(tables.curriculumItemSkills)
        .values({ itemId: first, linkedBy: "test", share: 1, skillId: school.skillId })
        .returning(),
    );

    await expect(open()).resolves.toMatchObject({
      set: { questions: expect.any(Array) as unknown[], skillId: school.skillId },
      topics: [],
    });
  });
});
