import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { type Account, signInToSchool, signOutOfSchool } from "../_test-utils/sign-in";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { saveRole, seeRoles } from "../roles/school-roles";
import { giveRole } from "../roles/staff-roles";
import { inviteFamilies, inviteStaff, seeFamiliesToInvite, seeStaffToInvite } from "./invite";
import { joinSchool, seeInvitation } from "./join-school";

const DAY_MS = 86_400_000;

async function signInNew(name = "Someone"): Promise<Account> {
  const account = await userFixture({ name });
  await signInToSchool(account);
  return account;
}

describe("an invitation", () => {
  let world: SchoolWorld;

  beforeAll(async () => {
    world = await makeSchoolWorld();
  }, 60_000);

  beforeEach(() => {
    signOutOfSchool();
  });

  async function inviteNewPerson({
    givenName,
    role = "teacher",
  }: {
    givenName: string;
    role?: string;
  }) {
    const { classId, schoolId } = world.home;

    return world.as("principal", async () => {
      const given = await changeSchool(giveRole, {
        classId: role === "teacher" ? classId : null,
        role,
        schoolId,
        studentId: null,
        who: { familyName: "Vale", givenName },
      });

      const personIds = given.status === "ready" ? [given.data.personId] : [];
      const answer = await changeSchool(inviteStaff, { isNew: false, personIds, schoolId });
      const [invited] = answer.status === "ready" ? answer.data.invited : [];

      if (!invited) {
        throw new Error(`Nobody was invited: ${given.status}, ${answer.status}`);
      }

      return invited;
    });
  }

  it("says who it's for and where before anything is saved, then joins the account they have", async () => {
    const { schoolId } = world.home;
    const invited = await inviteNewPerson({ givenName: "Iris" });
    signOutOfSchool();

    await expect(seeInvitation({ link: invited.link })).resolves.toMatchObject({
      invitation: {
        children: [],
        isIn: false,
        isSignedIn: false,
        person: "Iris Vale",
        roles: [{ name: null, role: "teacher" }],
        school: { name: "Riverside Middle School" },
      },
      status: "ready",
    });

    await expect(joinSchool({ link: invited.link })).resolves.toStrictEqual({
      status: "signedOut",
    });

    const iris = await signInNew();

    await expect(prisma.schoolLogin.count({ where: { userId: iris.id } })).resolves.toBe(0);

    await expect(joinSchool({ code: invited.code.toLowerCase() })).resolves.toStrictEqual({
      schoolId,
      status: "ready",
    });

    await expect(
      prisma.schoolLogin.findMany({ where: { userId: iris.id } }),
    ).resolves.toMatchObject([{ personId: invited.personId, schoolId }]);
  });

  it("opens once, whoever holds it and however many try at once", async () => {
    const invited = await inviteNewPerson({ givenName: "Omar" });
    await signInNew();

    const tries = await Promise.all(
      Array.from({ length: 6 }, () => joinSchool({ link: invited.link })),
    );

    expect(tries.filter(({ status }) => status === "ready")).toHaveLength(1);

    await signInNew("Somebody else");

    await expect(joinSchool({ link: invited.link })).resolves.toStrictEqual({ status: "used" });
    await expect(seeInvitation({ code: invited.code })).resolves.toStrictEqual({ status: "used" });
  });

  it("ends after fourteen days, and when a new one is made", async () => {
    const { schoolId } = world.home;
    const invited = await inviteNewPerson({ givenName: "Nell" });
    const days = (new Date(invited.until).getTime() - Date.now()) / DAY_MS;

    expect(Math.round(days)).toBe(14);

    const again = await world.as("principal", () =>
      changeSchool(inviteStaff, { isNew: true, personIds: [invited.personId], schoolId }),
    );

    const next = again.status === "ready" ? again.data.invited[0] : undefined;

    expect(next?.link).toBeDefined();

    await signInNew();

    await expect(seeInvitation({ link: invited.link })).resolves.toStrictEqual({ status: "ended" });

    await prisma.schoolKey.updateMany({
      data: { endsAt: new Date("2026-01-01") },
      where: { personId: invited.personId, stoppedAt: null },
    });

    await expect(joinSchool({ link: next?.link ?? "" })).resolves.toStrictEqual({
      status: "ended",
    });

    // One past its end makes room for the next.
    const third = await world.as("principal", () =>
      changeSchool(inviteStaff, { isNew: false, personIds: [invited.personId], schoolId }),
    );

    expect(third).toMatchObject({ data: { invited: [{ name: "Nell Vale" }] }, status: "ready" });
  });

  it("joins a teacher's own record when the school wrote their address on both, and keeps both", async () => {
    const { classId, personId, schoolId } = world.home;
    const account = world.accounts.mathTeacher;
    const teacherId = world.staffId("mathTeacher");

    const parent = await workInSchool(schoolId, ({ db }) =>
      db.schoolPerson.create({
        data: {
          children: { create: { childId: personId, maySee: true, relation: "mother" } },
          contacts: { create: { address: account.email.toLowerCase(), channel: "email" } },
          familyName: "Duarte",
          givenName: "Marina",
          searchName: "marina duarte",
        },
      }),
    );

    const parentId = parent?.id ?? "";

    const letters = await world.as("office", async () => {
      const seen = await askSchool(seeFamiliesToInvite, { classId });

      expect(seen).toMatchObject({
        data: [{ children: [{ name: "Ava Moss", relation: "mother" }], personId: parentId }],
      });

      return changeSchool(inviteFamilies, { classId, isNew: false, personIds: [parentId] });
    });

    const code = letters.status === "ready" ? (letters.data.invited[0]?.code ?? "") : "";
    await signInToSchool(account);

    await expect(seeInvitation({ code })).resolves.toMatchObject({
      invitation: { children: [{ name: "Ava", relation: "mother" }], isIn: false },
    });

    await expect(joinSchool({ code })).resolves.toStrictEqual({ schoolId, status: "ready" });

    const rows = await workInSchool(schoolId, async ({ db }) => ({
      children: await db.guardian.count({ where: { adultId: teacherId, childId: personId } }),
      merged: await db.schoolPerson.findUnique({ where: { id: parentId } }),
      roles: await db.schoolRole.count({ where: { endsAt: null, personId: teacherId } }),
    }));

    expect(rows).toMatchObject({ children: 1, merged: { mergedIntoId: teacherId }, roles: 1 });

    // The child's own history says who became their adult, where custody is read.
    const moved = await workInSchool(schoolId, ({ db }) =>
      db.schoolHistory.findFirst({
        where: { area: "custody", capability: "joinSchool", personId },
      }),
    );

    expect(moved).toMatchObject({ actorId: teacherId });

    await expect(
      prisma.schoolLogin.count({ where: { schoolId, userId: account.id } }),
    ).resolves.toBe(1);
  });

  it("gives nobody already there somebody else's children, and stays open for whom it's for", async () => {
    const { classId, personId, schoolId } = world.home;

    const mother = await workInSchool(schoolId, ({ db }) =>
      db.schoolPerson.create({
        data: {
          children: { create: { childId: personId, maySee: true, relation: "mother" } },
          givenName: "Hana",
          searchName: "hana",
        },
      }),
    );

    const motherId = mother?.id ?? "";

    const letters = await world.as("office", () =>
      changeSchool(inviteFamilies, {
        classId,
        inPerson: true,
        isNew: false,
        personIds: [motherId],
      }),
    );

    const link = letters.status === "ready" ? (letters.data.invited[0]?.link ?? "") : "";

    // Her letter, opened by a teacher who found it.
    await signInToSchool(world.accounts.mathTeacher);

    await expect(seeInvitation({ link })).resolves.toStrictEqual({ status: "otherPerson" });
    await expect(joinSchool({ link })).resolves.toStrictEqual({ status: "otherPerson" });

    const rows = await workInSchool(schoolId, async ({ db }) => ({
      adults: await db.guardian.count({ where: { adultId: motherId, childId: personId } }),
      person: await db.schoolPerson.findUnique({ where: { id: motherId } }),
    }));

    expect(rows).toMatchObject({ adults: 1, person: { mergedIntoId: null } });

    const hana = await signInNew();

    await expect(joinSchool({ link })).resolves.toStrictEqual({ schoolId, status: "ready" });

    await expect(
      prisma.schoolLogin.findMany({ where: { userId: hana.id } }),
    ).resolves.toMatchObject([{ personId: motherId }]);
  });

  it("moves nothing to the other parent when the address the school wrote is also theirs", async () => {
    const { classId, personId, schoolId } = world.home;
    const address = `home-${randomUUID()}@example.com`;

    const father = await prisma.user.update({
      data: { email: address },
      where: { id: world.accounts.father.id },
    });

    const mother = await workInSchool(schoolId, ({ db }) =>
      db.schoolPerson.create({
        data: {
          children: { create: { childId: personId, maySee: true, relation: "mother" } },
          contacts: { create: { address, channel: "email" } },
          familyName: "Moss",
          givenName: "Nora",
          searchName: "nora moss",
        },
      }),
    );

    const motherId = mother?.id ?? "";

    const letters = await world.as("office", () =>
      changeSchool(inviteFamilies, { classId, isNew: false, personIds: [motherId] }),
    );

    const link = letters.status === "ready" ? (letters.data.invited[0]?.link ?? "") : "";
    await signInToSchool(father);

    await expect(seeInvitation({ link })).resolves.toStrictEqual({ status: "otherPerson" });
    await expect(joinSchool({ link })).resolves.toStrictEqual({ status: "otherPerson" });

    await expect(
      workInSchool(schoolId, ({ db }) =>
        db.schoolPerson.findUnique({
          select: { _count: { select: { children: true, contacts: true } }, mergedIntoId: true },
          where: { id: motherId },
        }),
      ),
    ).resolves.toStrictEqual({ _count: { children: 1, contacts: 1 }, mergedIntoId: null });
  });

  it("for a parent who works there is made only by someone who may change families", async () => {
    const { personId, schoolId } = world.home;
    const invited = await inviteNewPerson({ givenName: "Pat", role: "finance" });

    await workInSchool(schoolId, ({ db }) =>
      db.guardian.create({
        data: { adultId: invited.personId, childId: personId, maySee: true, relation: "father" },
      }),
    );

    const access = {
      exports: "change",
      money: "change",
      roles: "change",
      settings: "see",
    } as const;

    await world.as("principal", () =>
      changeSchool(saveRole, { access, own: null, role: "finance", schoolId }),
    );

    const invite = () =>
      changeSchool(inviteStaff, { isNew: true, personIds: [invited.personId], schoolId });

    await expect(world.as("finance", invite)).resolves.toStrictEqual({
      reason: "notYours",
      status: "refused",
    });

    await expect(world.as("principal", invite)).resolves.toMatchObject({ status: "ready" });
  });

  it("typed wrong too often in a day opens nothing for that account, right or not", async () => {
    const invited = await inviteNewPerson({ givenName: "Teo" });
    signOutOfSchool();

    await expect(seeInvitation({ code: "BBBBBB" })).resolves.toStrictEqual({ status: "signedOut" });

    await signInNew();

    const wrong = await Promise.all(
      Array.from({ length: 14 }, () => seeInvitation({ code: "BBBBBB" })),
    );

    expect(wrong.map(({ status }) => status).toSorted()).toStrictEqual([
      ...Array.from({ length: 10 }, () => "notFound"),
      ...Array.from({ length: 4 }, () => "tooMany"),
    ]);

    await expect(seeInvitation({ code: invited.code })).resolves.toStrictEqual({
      status: "tooMany",
    });

    // What the email or the square holds can't be guessed, so it still opens.
    await expect(seeInvitation({ link: invited.link })).resolves.toMatchObject({ status: "ready" });
  });

  it("opens only the roles it was made for, so one given since needs a new code", async () => {
    const { schoolId } = world.home;
    const invited = await inviteNewPerson({ givenName: "Rui", role: "finance" });

    await world.as("principal", () =>
      changeSchool(giveRole, {
        classId: null,
        role: "principal",
        schoolId,
        studentId: null,
        who: { personId: invited.personId },
      }),
    );

    await signInNew();

    await expect(seeInvitation({ link: invited.link })).resolves.toStrictEqual({ status: "ended" });
    await expect(joinSchool({ code: invited.code })).resolves.toStrictEqual({ status: "ended" });

    const next = await world.as("principal", () =>
      changeSchool(inviteStaff, { isNew: false, personIds: [invited.personId], schoolId }),
    );

    const code = next.status === "ready" ? (next.data.invited[0]?.code ?? "") : "";

    expect(code).not.toBe(invited.code);

    await signInNew();

    await expect(joinSchool({ code })).resolves.toStrictEqual({ schoolId, status: "ready" });
  });

  it("is only for the staff who can't sign in yet, and made up for nobody", async () => {
    const { schoolId } = world.home;
    const waiting = await inviteNewPerson({ givenName: "Wren" });

    const staff = await world.as("principal", () => askSchool(seeStaffToInvite, { schoolId }));
    const people = staff.status === "ready" ? staff.data : [];

    expect(people.find(({ personId }) => personId === waiting.personId)).toMatchObject({
      classNames: ["6A"],
      name: "Wren Vale",
      until: waiting.until,
    });

    expect(people.map(({ personId }) => personId)).not.toContain(world.staffId("homeroom"));

    const others = await world.as("principal", () =>
      changeSchool(inviteStaff, {
        isNew: false,
        personIds: [world.staffId("homeroom"), world.home.personId, randomUUID()],
        schoolId,
      }),
    );

    expect(others).toMatchObject({ data: { invited: [] }, status: "ready" });

    const roles = await world.as("principal", () => askSchool(seeRoles, { schoolId }));
    const teachers = roles.status === "ready" ? roles.data.roles[0] : undefined;

    expect(teachers?.people.find(({ name }) => name === "Wren Vale")).toMatchObject({
      hasLogin: false,
    });
  });
});
