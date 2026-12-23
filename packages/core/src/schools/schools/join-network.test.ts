import { prisma } from "@zoonk/db";
import { beforeAll, describe, expect, it } from "vitest";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { signInToSchool } from "../_test-utils/sign-in";
import { inSchools } from "../access/in-schools";
import { changeSchool } from "../access/run-school-capability";
import { readSchoolFacts } from "../access/school-facts";
import { recordSecondStep } from "../access/second-step";
import { workInSchool } from "../access/work-in-school";
import { addSchoolToNetwork, joinNetwork, leaveNetwork } from "./join-network";

async function signIn(account: { email: string; id: string; name: string }) {
  const sessionId = await signInToSchool(account);
  await recordSecondStep({ sessionId, userId: account.id });
}

describe("a school and a town", () => {
  let world: SchoolWorld;

  beforeAll(async () => {
    world = await makeSchoolWorld();

    // The town's head, who answers for it. Its office only sees.
    await workInSchool(world.townId, async ({ db }) => {
      const person = await db.schoolLogin.findFirstOrThrow({
        where: { userId: world.accounts.townOffice.id },
      });

      await db.schoolRole.create({
        data: { personId: person.personId, reach: "school", role: "principal" },
      });
    });
  });

  it("a school that points itself at a confirmed town isn't confirmed by it", async () => {
    const { practice, townId } = world;
    const pair = { networkId: townId, schoolId: practice.schoolId };
    await signIn(world.accounts.practicePrincipal);

    await expect(changeSchool(joinNetwork, pair)).resolves.toMatchObject({
      data: { status: "asked" },
    });

    // Saying yes twice is still one side.
    await expect(changeSchool(joinNetwork, pair)).resolves.toMatchObject({
      data: { status: "asked" },
    });

    await expect(readSchoolFacts(practice.schoolId)).resolves.toMatchObject({
      isConfirmed: false,
      keepsRecords: false,
      parentId: null,
    });

    await signIn(world.accounts.townOffice);

    await expect(changeSchool(addSchoolToNetwork, pair)).resolves.toMatchObject({
      data: { status: "joined" },
    });

    await expect(readSchoolFacts(practice.schoolId)).resolves.toMatchObject({
      isConfirmed: true,
      parentId: townId,
    });
  });

  it("a town that claims a school reads none of it until the school says yes", async () => {
    const { stranger, townId } = world;
    await signIn(world.accounts.townOffice);

    await expect(
      changeSchool(addSchoolToNetwork, { networkId: townId, schoolId: stranger.schoolId }),
    ).resolves.toMatchObject({ data: { status: "asked" } });

    await expect(readSchoolFacts(stranger.schoolId)).resolves.toMatchObject({ parentId: null });
  });

  it("the school leaves alone, and no change of its own can write its town or its confirmation", async () => {
    const { schoolId } = world.practice;
    await signIn(world.accounts.practicePrincipal);

    await expect(changeSchool(leaveNetwork, { schoolId })).resolves.toMatchObject({
      status: "ready",
    });

    await expect(readSchoolFacts(schoolId)).resolves.toMatchObject({ parentId: null });

    const change = await readSchoolFacts(schoolId);

    const tries = [{ parentId: world.townId }, { confirmedAt: new Date() }].map((data) =>
      inSchools({ change: change ?? undefined, read: [] }, (db) =>
        db.school.updateMany({ data, where: { id: schoolId } }),
      ),
    );

    await expect(Promise.any(tries)).rejects.toThrow(/All promises were rejected/u);

    await expect(prisma.school.findUnique({ where: { id: schoolId } })).resolves.toMatchObject({
      confirmedAt: null,
      parentId: null,
    });
  });
});
