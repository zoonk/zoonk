import { forbidAi } from "@zoonk/testing/forbid-ai";
import { beforeEach, describe, expect, it } from "vitest";
import { ANA, BO, CY, DEE, makeTestSchool, ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { changeTest } from "./draft-test";
import { giveTest } from "./give-test";
import { seeTest } from "./see-test";
import { startTest } from "./take-test";

const see = (assignmentId: string) => ready(askSchool(seeTest, { assignmentId }));

describe("who takes a test", () => {
  beforeEach(forbidAi);

  it("is whoever the teacher picked, and nobody else in the class can open it", async () => {
    const school = await makeTestSchool();
    const [ana, bo] = [school.enrollmentId(ANA), school.enrollmentId(BO)];

    const assignmentId = await school.give([
      { enrollmentIds: [ana, bo], kind: "students" },
      { kind: "way", way: "screens" },
    ]);

    const given = await see(assignmentId);

    expect(given).toMatchObject({ canBeFor: null, isForAll: false });

    expect(new Set(given.students.map(({ enrollmentId }) => enrollmentId))).toStrictEqual(
      new Set([ana, bo]),
    );

    await school.asStudent(ANA, () => ready(changeSchool(startTest, { assignmentId })));

    await expect(
      school.asStudent(CY, () => changeSchool(startTest, { assignmentId })),
    ).resolves.not.toMatchObject({ status: "ready" });
  });

  it("goes back to the whole class, and is never for somebody outside it", async () => {
    const school = await makeTestSchool();
    const assignmentId = await school.draft([{ kind: "way", way: "cards" }]);

    const pick = (...names: (typeof ANA)[]) =>
      changeSchool(changeTest, {
        assignmentId,
        change: { enrollmentIds: names.map((name) => school.enrollmentId(name)), kind: "students" },
      });

    await ready(pick(CY));

    // A few hold up no cards together, and everybody is still there to pick from.
    await expect(see(assignmentId)).resolves.toMatchObject({
      canBeFor: [{}, {}, {}],
      students: [{ enrollmentId: school.enrollmentId(CY) }],
      way: "paper",
    });

    await expect(pick(DEE)).resolves.toMatchObject({ reason: "notInClass", status: "refused" });

    await ready(pick());
    await ready(changeSchool(giveTest, { assignmentId, when: null }));

    await expect(see(assignmentId)).resolves.toMatchObject({
      isForAll: true,
      students: [{}, {}, {}],
    });
  });

  it("is always everybody for a class's first test", async () => {
    const school = await makeTestSchool();
    const assignmentId = await school.draft([], true);

    await expect(see(assignmentId)).resolves.toMatchObject({ canBeFor: null });

    await expect(
      changeSchool(changeTest, {
        assignmentId,
        change: { enrollmentIds: [school.enrollmentId(ANA)], kind: "students" },
      }),
    ).resolves.toMatchObject({ status: "refused" });
  });
});
