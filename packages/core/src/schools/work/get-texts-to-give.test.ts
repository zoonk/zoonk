import { userFixture } from "@zoonk/testing/fixtures/users";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { describe, expect, it } from "vitest";
import { followCurriculum } from "../_test-utils/followed-items";
import { toMathTeacher } from "../_test-utils/math-teacher";
import { signInToSchool } from "../_test-utils/sign-in";
import { makeTestSchool } from "../_test-utils/test-school";
import { writeItems } from "../_test-utils/written-item";
import { getWritingIdeas } from "./get-texts-to-give";

describe("what we have for a class to write", () => {
  it("is about the topics it's at, and nothing for a class whose topics have none", async () => {
    forbidAi();
    const teacher = await userFixture({ name: "Grace Lin" });
    const school = await makeTestSchool({ staff: [toMathTeacher(teacher.email)] });
    const { curriculum } = await writeItems({ isWriting: true });
    const classSubjectId = school.subjectId("6A", "math");

    await signInToSchool(teacher);

    await expect(getWritingIdeas({ classSubjectId })).resolves.toStrictEqual([]);

    await followCurriculum(school, { curriculum });

    await expect(getWritingIdeas({ classSubjectId })).resolves.toMatchObject([
      { title: "One recess or two?" },
    ]);
  });
});
