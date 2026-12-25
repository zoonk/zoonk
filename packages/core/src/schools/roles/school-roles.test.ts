import { db, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it } from "vitest";
import { addPerson } from "../_test-utils/add-person";
import { type Persona, type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { signInToSchool, signOutOfSchool } from "../_test-utils/sign-in";
import { type RoleAccess } from "../access/roles";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { recordSecondStep } from "../access/second-step";
import { workInSchool } from "../access/work-in-school";
import { inviteStaff } from "../invitations/invite";
import { seeClassKeys } from "../keys/class-keys";
import { getMyAreas } from "../schools/my-schools";
import { type RoleReach } from "./role-list";
import { dropRole, saveRole, seeRoles } from "./school-roles";
import { endRole, giveRole } from "./staff-roles";

describe("who sees what in a school", () => {
  let world: SchoolWorld;

  beforeEach(async () => {
    world = await makeSchoolWorld();
    signOutOfSchool();
  });

  const save = ({
    access,
    as = "principal",
    own = null,
    role,
  }: {
    access: RoleAccess;
    as?: Persona;
    own?: { name: string; reach: RoleReach } | null;
    role: string | null;
  }) =>
    world.as(as, () =>
      changeSchool(saveRole, { access, own, role, schoolId: world.home.schoolId }),
    );

  const readRole = async (role: string) => {
    const { schoolId } = world.home;
    const seen = await world.as("principal", () => askSchool(seeRoles, { schoolId }));
    return seen.status === "ready" ? seen.data.roles.find((one) => one.role === role) : undefined;
  };

  const findRoleId = async (persona: Parameters<SchoolWorld["staffId"]>[0]) => {
    const role = await workInSchool(world.home.schoolId, ({ db: client }) =>
      client.query.schoolRoles.findFirst({ where: { personId: world.staffId(persona) } }),
    );

    return role?.id ?? "";
  };

  it("changes for everyone who has the role, and comes back as it was", async () => {
    const { classId, schoolId } = world.home;
    const before = await readRole("teacher");
    const { keys: _keys, ...access } = before?.access ?? {};

    await expect(save({ access, role: "teacher" })).resolves.toMatchObject({ status: "ready" });

    const open = () => world.as("mathTeacher", () => askSchool(seeClassKeys, { classId }));

    await expect(open()).resolves.toStrictEqual({ status: "notFound" });
    await expect(readRole("teacher")).resolves.toMatchObject({ access, isChanged: true });

    await expect(
      world.as("principal", () => changeSchool(dropRole, { role: "teacher", schoolId })),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(open()).resolves.toMatchObject({ status: "ready" });
  });

  it("takes a role of the school's own, with its name and what it's for", async () => {
    const { personId, schoolId } = world.home;

    const saved = await save({
      access: { health: "see", people: "see" },
      own: { name: "Speech therapist", reach: "students" },
      role: null,
    });

    const role = saved.status === "ready" ? saved.data.role : "";

    await expect(
      save({ access: {}, own: { name: "speech therapist", reach: "school" }, role: null }),
    ).resolves.toStrictEqual({ reason: "nameTaken", status: "refused" });

    const give = (studentId: string | null) =>
      world.as("principal", () =>
        changeSchool(giveRole, {
          classId: null,
          role,
          schoolId,
          studentId,
          who: { familyName: "Reis", givenName: "Lucia" },
        }),
      );

    await expect(give(null)).resolves.toStrictEqual({ reason: "noStudent", status: "refused" });
    await expect(give(personId)).resolves.toMatchObject({ status: "ready" });

    await expect(readRole(role)).resolves.toMatchObject({
      name: "Speech therapist",
      people: [{ name: "Lucia Reis", studentName: "Ava Moss" }],
      reach: "students",
    });

    await expect(
      world.as("principal", () => changeSchool(dropRole, { role, schoolId })),
    ).resolves.toStrictEqual({ reason: "inUse", status: "refused" });
  });

  it("never lets someone give what they don't have", async () => {
    const { schoolId } = world.home;
    const office = await readRole("office");

    // The principal lets the office change roles. It has no plans, no marks to change and no money.
    await save({ access: { ...office?.access, roles: "change" }, role: "office" });

    await expect(
      save({ access: { ...office?.access, money: "change" }, as: "office", role: "office" }),
    ).resolves.toStrictEqual({ reason: "notYours", status: "refused" });

    await expect(
      save({
        access: { marks: "change" },
        as: "office",
        own: { name: "Friend", reach: "school" },
        role: null,
      }),
    ).resolves.toStrictEqual({ reason: "notYours", status: "refused" });

    await expect(
      world.as("office", () =>
        changeSchool(giveRole, {
          classId: null,
          role: "principal",
          schoolId,
          studentId: null,
          who: { personId: world.staffId("office") },
        }),
      ),
    ).resolves.toStrictEqual({ reason: "notYours", status: "refused" });

    // Taking away is theirs to do, and so is giving what they have.
    await expect(
      save({ access: { people: "see" }, as: "office", role: "finance" }),
    ).resolves.toMatchObject({ status: "ready" });
  });

  it("never lets anyone in a town give its office, or make it see more", async () => {
    const { townId } = world;

    const principal = await workInSchool(townId, ({ db: client }) =>
      addPerson(client, {
        givenName: "Petra",
        roles: [{ reach: "school", role: "principal" }],
        searchName: "petra",
      }),
    );

    const account = await userFixture({ name: "Petra" });
    const personId = principal?.id ?? "";
    await db.insert(tables.schoolLogins).values({ personId, schoolId: townId, userId: account.id });
    const sessionId = await signInToSchool(account);
    await recordSecondStep({ sessionId, userId: account.id });

    await expect(
      changeSchool(giveRole, {
        classId: null,
        role: "townOffice",
        schoolId: townId,
        studentId: null,
        who: { personId },
      }),
    ).resolves.toStrictEqual({ reason: "notYours", status: "refused" });

    // Somebody our team gave it to, who hasn't signed in yet.
    const office = await workInSchool(townId, ({ db: client }) =>
      addPerson(client, {
        givenName: "Odete",
        roles: [{ reach: "network", role: "townOffice" }],
        searchName: "odete",
      }),
    );

    await expect(
      changeSchool(inviteStaff, { isNew: false, personIds: [office?.id ?? ""], schoolId: townId }),
    ).resolves.toStrictEqual({ reason: "notYours", status: "refused" });

    const change = (access: RoleAccess) =>
      changeSchool(saveRole, { access, own: null, role: "townOffice", schoolId: townId });

    await expect(change({ health: "see" })).resolves.toStrictEqual({
      reason: "notYours",
      status: "refused",
    });

    await expect(change({ people: "see" })).resolves.toMatchObject({ status: "ready" });

    await expect(
      changeSchool(dropRole, { role: "townOffice", schoolId: townId }),
    ).resolves.toMatchObject({ status: "ready" });
  });

  it("never leaves a school with nobody who can change it", async () => {
    const { schoolId } = world.home;
    const principal = await readRole("principal");
    const { roles: _roles, ...access } = principal?.access ?? {};

    await expect(save({ access, role: "principal" })).resolves.toStrictEqual({
      reason: "lastOne",
      status: "refused",
    });

    const roleId = await findRoleId("principal");

    await expect(
      world.as("principal", () => changeSchool(endRole, { roleId, schoolId })),
    ).resolves.toStrictEqual({ reason: "lastOne", status: "refused" });

    // Someone else with the right who can't sign in doesn't count. One who can does.
    await expect(readRole("principal")).resolves.toMatchObject({ people: [{ hasLogin: true }] });

    await world.as("principal", () =>
      changeSchool(giveRole, {
        classId: null,
        role: "principal",
        schoolId,
        studentId: null,
        who: { personId: world.staffId("coordinator") },
      }),
    );

    await expect(
      world.as("principal", () => changeSchool(endRole, { roleId, schoolId })),
    ).resolves.toMatchObject({ status: "ready" });
  });

  it("ends for someone at once here, while their other school goes on", async () => {
    const { classId, schoolId } = world.home;
    const account = world.accounts.teacherAndParent;

    const login = foundRow(
      await db.query.schoolLogins.findFirst({ where: { schoolId, userId: account.id } }),
    );

    const role = await workInSchool(schoolId, ({ db: client }) =>
      client.query.schoolRoles.findFirst({ where: { personId: login.personId } }).then(foundRow),
    );

    await expect(
      world.as("principal", () => changeSchool(endRole, { roleId: role?.id ?? "", schoolId })),
    ).resolves.toMatchObject({ status: "ready" });

    await signInToSchool(account);

    await expect(askSchool(seeClassKeys, { classId })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(getMyAreas({ schoolId })).resolves.toStrictEqual({});
  });
});
