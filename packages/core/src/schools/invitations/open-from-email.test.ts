import { randomUUID } from "node:crypto";
import { db } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { resetMail } from "../_test-utils/reset-mail";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { signInToSchool, signOutOfSchool } from "../_test-utils/sign-in";
import { ready } from "../_test-utils/test-school";
import { changeSchool } from "../access/run-school-capability";
import { addGuardian } from "../people/custody";
import { giveRole } from "../roles/staff-roles";
import { emailFamilies, emailInvitations } from "./email-invitations";
import { inviteStaff } from "./invite";
import { joinSchool, seeInvitation } from "./join-school";

vi.mock("@zoonk/auth", () => import("../../../../auth/src/testing"));

const someAddress = () => `teacher-${randomUUID()}@example.com`;

function readLastMail() {
  const body = vi.mocked(sendEmail).mock.calls.at(-1)?.[0].htmlBody ?? "";
  const address = /href="(?<url>[^"]*join[^"]*)"/u.exec(body)?.groups?.url;
  return { code: /\b\d{6}\b/u.exec(body)?.[0] ?? "", url: address ? new URL(address) : null };
}

describe("an invitation opened from its email", () => {
  let world: SchoolWorld;

  beforeAll(async () => {
    world = await makeSchoolWorld();
  }, 60_000);

  beforeEach(() => {
    resetMail();
    signOutOfSchool();
  });

  async function addTeacher(givenName: string) {
    const { classId, classSubjectId, schoolId } = world.home;

    const { personId } = await ready(
      world.as("principal", () =>
        changeSchool(giveRole, {
          places: [{ classId, classSubjectId }],
          role: "teacher",
          schoolId,
          who: { familyName: "Vale", givenName },
        }),
      ),
    );

    return personId;
  }

  async function emailTo({ email, personId }: { email: string; personId: string }) {
    const { schoolId } = world.home;

    await ready(
      world.as("principal", () =>
        emailInvitations({ people: [{ email, personId }], school: "Riverside", schoolId }),
      ),
    );

    signOutOfSchool();
    return { link: readLastMail().url?.hash.slice(1) ?? "" };
  }

  const findLogin = (email: string) =>
    db.query.schoolLogins.findFirst({
      where: { schoolId: world.home.schoolId, user: { email } },
      with: { user: { columns: { name: true, username: true } } },
    });

  it("lets somebody new in with one press, called what the school wrote", async () => {
    const email = someAddress();
    const personId = await addTeacher("Iris");
    const proof = await emailTo({ email, personId });

    expect(readLastMail().url?.pathname).toBe("/en/join");

    await expect(seeInvitation(proof)).resolves.toMatchObject({
      invitation: {
        isIn: false,
        jobs: [
          { class: { name: "6A" }, role: "teacher", subject: { name: { en: "Mathematics" } } },
        ],
        needsLogin: false,
      },
      status: "ready",
    });

    await expect(joinSchool(proof)).resolves.toMatchObject({ status: "ready" });

    await expect(findLogin(email)).resolves.toMatchObject({
      personId,
      user: { name: "Iris Vale", username: expect.any(String) },
    });
  });

  it("asks an address with an account for a code, then and each time it's their way back in", async () => {
    const { email } = await userFixture({ email: someAddress(), name: "Nara Vale" });
    const personId = await addTeacher("Nara");
    const proof = await emailTo({ email, personId });
    const needed = { sentTo: email, status: "codeNeeded" };

    await expect(joinSchool(proof)).resolves.toStrictEqual(needed);

    const { code } = readLastMail();
    const wrong = code === "000000" ? "000001" : "000000";

    await expect(joinSchool(proof, wrong)).resolves.toStrictEqual({ status: "codeWrong" });
    await expect(findLogin(email)).resolves.toBeUndefined();
    await expect(joinSchool(proof, code)).resolves.toMatchObject({ status: "ready" });
    await expect(findLogin(email)).resolves.toMatchObject({ personId });

    signOutOfSchool();

    // Whoever the email was forwarded to since learns nothing about them.
    await expect(seeInvitation(proof)).resolves.toMatchObject({
      invitation: { children: [], isIn: false, jobs: [], person: null },
      status: "ready",
    });

    await expect(joinSchool(proof)).resolves.toStrictEqual(needed);

    await expect(joinSchool(proof, readLastMail().code)).resolves.toMatchObject({
      status: "ready",
    });
  });

  it("is for whose email it is, whoever was signed in at that computer", async () => {
    const colleague = await userFixture({ name: "Someone else" });
    const email = someAddress();
    const personId = await addTeacher("Olga");
    const proof = await emailTo({ email, personId });
    await signInToSchool(colleague);

    await expect(joinSchool(proof)).resolves.toMatchObject({ status: "ready" });
    await expect(findLogin(email)).resolves.toMatchObject({ personId });
    await expect(findLogin(colleague.email)).resolves.toBeUndefined();
  });

  it("signs nobody in with the link a school prints, or with a proof nobody sent", async () => {
    const personId = await addTeacher("Teo");
    const { link } = await emailTo({ email: someAddress(), personId });
    const [printed = "", proof = ""] = link.split(".");

    const answer = await world.as("principal", () =>
      changeSchool(inviteStaff, {
        isNew: false,
        personIds: [personId],
        schoolId: world.home.schoolId,
      }),
    );

    expect(JSON.stringify(answer)).toContain(printed);
    expect(JSON.stringify(answer)).not.toContain(proof);

    signOutOfSchool();

    for (const sent of [printed, `${printed}.${proof.toLowerCase()}`, `${printed}.`]) {
      // oxlint-disable-next-line no-await-in-loop -- One after the other.
      await expect(joinSchool({ link: sent })).resolves.toStrictEqual({ status: "signedOut" });
    }
  });

  it("lets a parent in the same way, and leaves out whoever the school has no address for", async () => {
    const { classId, personId: childId } = world.home;
    const email = someAddress();

    const addParent = async (givenName: string, address: string | null) => {
      const { adultId } = await ready(
        world.as("office", () =>
          changeSchool(addGuardian, {
            adult: { contact: address ? { address } : null, familyName: "Moss", givenName },
            getsMessages: true,
            mayPickUp: true,
            maySee: true,
            personId: childId,
            relation: "guardian",
          }),
        ),
      );

      return adultId;
    };

    const personIds = [await addParent("Rosa", email), await addParent("Otto", null)];
    const sent = await ready(world.as("office", () => emailFamilies({ classId, personIds })));

    expect(sent).toStrictEqual({ sent: 1, unsent: [] });
    expect(vi.mocked(sendEmail).mock.calls.at(-1)?.[0].subject).toContain("Ava Moss");

    signOutOfSchool();

    await expect(
      joinSchool({ link: readLastMail().url?.hash.slice(1) ?? "" }),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(findLogin(email)).resolves.toMatchObject({ personId: personIds[0] });
  });

  it("ends the link that went to a wrong address once it's sent to the right one", async () => {
    const personId = await addTeacher("Ugo");
    const first = await emailTo({ email: someAddress(), personId });
    const second = await emailTo({ email: someAddress(), personId });

    await expect(joinSchool(first)).resolves.toStrictEqual({ status: "ended" });
    await expect(joinSchool(second)).resolves.toMatchObject({ status: "ready" });
  });
});
