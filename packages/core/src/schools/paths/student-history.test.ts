import { forbidAi } from "@zoonk/testing/forbid-ai";
import { beforeEach, describe, expect, it } from "vitest";
import { ANA, makeTestSchool, ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { saveSheet } from "../tests/save-sheet";
import { seeStudentWork } from "./see-student-work";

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
});
