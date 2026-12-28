import { sendSecondStepCode } from "@zoonk/auth/school-emails";
import { db, tables } from "@zoonk/db";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { signInToSchool, signInWithSchoolSession, signOutOfSchool } from "../_test-utils/sign-in";
import { saveHealthNote } from "../people/health-notes";
import { listPeople } from "../people/list-people";
import { askSecondStep, passSecondStep } from "./pass-second-step";
import { askSchool, changeSchool } from "./run-school-capability";

vi.mock("@zoonk/auth/school-emails", () => ({ sendSecondStepCode: vi.fn() }));

function getSentCode(): string {
  return vi.mocked(sendSecondStepCode).mock.lastCall?.[0].code ?? "";
}

describe("the second step", () => {
  let world: SchoolWorld;

  beforeEach(async () => {
    world = await makeSchoolWorld();
    vi.mocked(sendSecondStepCode).mockClear();
    signOutOfSchool();
  });

  const write = () =>
    changeSchool(saveHealthNote, {
      isAlert: true,
      kind: "allergy",
      personId: world.home.personId,
      words: "Peanuts",
    });

  it("is asked before what few people may do, and a code by email opens it", async () => {
    const { principal } = world.accounts;
    await signInToSchool(principal);
    const { schoolId } = world.home;

    await expect(askSchool(listPeople, { kind: "students", schoolId })).resolves.toMatchObject({
      status: "ready",
    });

    await expect(write()).resolves.toStrictEqual({ status: "secondStepNeeded" });

    await expect(askSecondStep({ byEmail: false })).resolves.toStrictEqual({
      email: principal.email,
      status: "code",
    });

    // Asked twice, the email already on its way still works.
    await askSecondStep({ byEmail: false });

    expect(sendSecondStepCode).toHaveBeenCalledOnce();

    await expect(passSecondStep({ code: getSentCode() })).resolves.toStrictEqual({
      status: "passed",
    });

    await expect(write()).resolves.toMatchObject({ status: "ready" });

    // Another device of the same person asks for itself, and a code opens once.
    await signInToSchool(principal);

    await expect(write()).resolves.toStrictEqual({ status: "secondStepNeeded" });

    await expect(passSecondStep({ code: getSentCode() })).resolves.toStrictEqual({
      status: "gone",
    });
  });

  it("isn't asked of someone who just logged in", async () => {
    await signInToSchool(world.accounts.principal, new Date());

    await expect(write()).resolves.toMatchObject({ status: "ready" });
  });

  it("takes five wrong codes and then not even the right one", async () => {
    await signInToSchool(world.accounts.principal);
    await askSecondStep({ byEmail: true });
    const code = getSentCode();
    const wrong = code === "000000" ? "111111" : "000000";

    const tries = await Promise.all(
      Array.from({ length: 5 }, () => passSecondStep({ code: wrong })),
    );

    expect(tries.map(({ status }) => status).toSorted()).toStrictEqual([
      "gone",
      ...Array.from({ length: 4 }, () => "wrong"),
    ]);

    await expect(passSecondStep({ code })).resolves.toStrictEqual({ status: "gone" });
    await expect(write()).resolves.toStrictEqual({ status: "secondStepNeeded" });

    // A new one comes at once, however soon.
    await askSecondStep({ byEmail: true });

    expect(sendSecondStepCode).toHaveBeenCalledTimes(2);

    await expect(passSecondStep({ code: getSentCode() })).resolves.toStrictEqual({
      status: "passed",
    });
  });

  it("asks for a passkey first from someone who has one, and still offers the email", async () => {
    const { principal } = world.accounts;
    await signInToSchool(principal);

    await db
      .insert(tables.passkeys)
      .values({
        backedUp: true,
        counter: 0,
        credentialID: `credential-${principal.id}`,
        deviceType: "multiDevice",
        publicKey: "AA==",
        userId: principal.id,
      });

    await expect(askSecondStep({ byEmail: false })).resolves.toMatchObject({
      options: { allowCredentials: [{ id: `credential-${principal.id}` }] },
      status: "passkey",
    });

    expect(sendSecondStepCode).not.toHaveBeenCalled();
    await expect(askSecondStep({ byEmail: true })).resolves.toMatchObject({ status: "code" });
  });

  it("is never a child's or a family's to take", async () => {
    const { personId, schoolId } = world.home;
    await signInWithSchoolSession({ personId, schoolId });

    await expect(askSecondStep({ byEmail: true })).resolves.toStrictEqual({ status: "signedOut" });

    await expect(passSecondStep({ code: "123456" })).resolves.toStrictEqual({
      status: "signedOut",
    });

    expect(sendSecondStepCode).not.toHaveBeenCalled();
  });
});
