import { db, eq, tables } from "@zoonk/db";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { beforeAll, describe, expect, it } from "vitest";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { giveWork } from "../work/give-work";
import { seePractice } from "../work/practice";
import { switchSigning } from "./switch-signing";

let world: SchoolWorld;

/** Practice in Portuguese, given to one student. */
async function givePractice(): Promise<string> {
  const skill = await skillFixture({ language: "pt" });
  const item = await itemFixture({ language: "pt", skillId: skill.id, stage: "youngTeens" });
  const { classSubjectId, enrollmentId } = world.home;

  const given = await world.as("mathTeacher", () =>
    changeSchool(giveWork, {
      classSubjectId,
      dueOn: null,
      enrollmentIds: [enrollmentId],
      work: { itemIds: [item.id], kind: "practice", skillId: skill.id },
    }),
  );

  if (given.status !== "ready") {
    throw new Error(`Expected practice, not ${JSON.stringify(given)}`);
  }

  return given.data.assignmentId;
}

function see(assignmentId: string) {
  return world.as("student", () => askSchool(seePractice, { assignmentId }));
}

describe("having lessons signed", () => {
  beforeAll(async () => {
    world = await makeSchoolWorld();

    await db
      .update(tables.schools)
      .set({ place: "BR-SP" })
      .where(eq(tables.schools.id, world.home.schoolId));
  });

  it("is asked for once, and then stays on for everything they're given", async () => {
    const { classSubjectId, personId } = world.home;

    const switchTo = (isOn: boolean) =>
      world.as("student", () => changeSchool(switchSigning, { classSubjectId, isOn, personId }));

    const first = await givePractice();

    await expect(see(first)).resolves.toMatchObject({
      data: { signed: { signing: { isMath: false, isOn: false, name: "Libras", personId } } },
    });

    await expect(switchTo(true)).resolves.toMatchObject({
      data: { isMath: true },
      status: "ready",
    });

    const second = await givePractice();

    await expect(see(second)).resolves.toMatchObject({
      data: { signed: { signing: { isMath: true, isOn: true } } },
    });

    await switchTo(false);

    await expect(see(second)).resolves.toMatchObject({
      data: { signed: { signing: { isMath: false, isOn: false } } },
    });
  });
});
