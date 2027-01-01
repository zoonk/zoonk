import { randomUUID } from "node:crypto";
import { foundRow } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { runDeferredWork } from "../../_test-utils/deferred-work";
import { resetMail } from "../_test-utils/reset-mail";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { takeDueSchoolWork } from "../due/school-due";
import { seeClassKeys } from "../keys/class-keys";
import { WAY_IN_WORK, emailClass, sendWayIn } from "../keys/email-class";
import { addContact, seeContacts } from "./family";
import { saveStudentEmails } from "./student-emails";

vi.mock("@zoonk/mailer", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  sendEmail: vi.fn<typeof sendEmail>(),
}));

describe("a student's own email", { timeout: 60_000 }, () => {
  let world: SchoolWorld;
  let email: string;

  const save = (emails: string, personId = world.home.personId) =>
    world.as("office", () => changeSchool(saveStudentEmails, { emails, personId }));

  const takeDue = async () => {
    const taken = await takeDueSchoolWork({ kind: WAY_IN_WORK, limit: 50, now: new Date() });
    return taken.filter(({ schoolId }) => schoolId === world.home.schoolId);
  };

  beforeEach(async () => {
    world = await makeSchoolWorld();
    email = `ava-${randomUUID()}@uni.example`;
    resetMail();
    runDeferredWork();
  }, 60_000);

  it("is the university's, their own or both, and is never where their family is written to", async () => {
    const own = `ava-${randomUUID()}@mail.example`;

    await expect(save(`${email.toUpperCase()}, ${own}`)).resolves.toMatchObject({
      status: "ready",
    });

    const seen = await world.as("office", () =>
      askSchool(seeContacts, { personId: world.home.personId }),
    );

    expect(seen).toMatchObject({ data: { own: [], studentEmails: [email, own] }, status: "ready" });

    await expect(save("ava at uni")).resolves.toMatchObject({ reason: "unreadableEmail" });
    // Half of what was typed isn't what they meant.
    await expect(save(`${email}, ava@`)).resolves.toMatchObject({ reason: "unreadableEmail" });
    await expect(save(email)).resolves.toMatchObject({ status: "ready" });

    const kept = await world.within((client) => client.query.studentEmails.findMany());

    expect(kept.map(({ address }) => address)).toStrictEqual([email]);
  });

  it("is never one of their family's, whichever was written first", async () => {
    const { home } = world;
    const mothers = world.accounts.mother.email.toLowerCase();

    await expect(save(mothers)).resolves.toMatchObject({ reason: "familyEmail" });

    await save(email);

    const { adultId } = foundRow(
      await world.within((client) =>
        client.query.guardians.findFirst({ where: { childId: home.personId, maySee: true } }),
      ),
    );

    await expect(
      world.as("office", () => changeSchool(addContact, { address: email, personId: adultId })),
    ).resolves.toMatchObject({ reason: "studentEmail", status: "refused" });
  });

  it("isn't kept in a practice space, or for somebody who doesn't study there", async () => {
    await expect(
      world.asPracticePrincipal(() =>
        changeSchool(saveStudentEmails, { emails: email, personId: world.practice.personId }),
      ),
    ).resolves.toMatchObject({ reason: "practiceSpace", status: "refused" });

    await expect(save(email, world.staffId("mathTeacher"))).resolves.toMatchObject({
      reason: "notFound",
      status: "refused",
    });
  });

  it("is said to a teacher where the class logs in, and to a substitute only that it's there", async () => {
    await save(email);
    const { classId } = world.home;

    const see = async (persona: "mathTeacher" | "substitute") => {
      const seen = await world.as(persona, () => askSchool(seeClassKeys, { classId }));

      return seen.status === "ready"
        ? seen.data.students.map(({ emails, hasEmail }) => ({ emails, hasEmail }))
        : seen.status;
    };

    const without = { emails: [], hasEmail: false };

    await expect(see("mathTeacher")).resolves.toStrictEqual([
      { emails: [email], hasEmail: true },
      without,
    ]);

    await expect(see("substitute")).resolves.toStrictEqual([
      { emails: [], hasEmail: true },
      without,
    ]);

    // Only whoever can write one on a student's page is sent there.
    const addsEmails = async (persona: "mathTeacher" | "office") => {
      const seen = await world.as(persona, () => askSchool(seeClassKeys, { classId }));
      return seen.status === "ready" ? seen.data.addsEmails : null;
    };

    await expect(addsEmails("mathTeacher")).resolves.toBe(false);
    await expect(addsEmails("office")).resolves.toBe(true);
  });

  it("gets one letter with the way in however often it's asked for, and none once it's taken off", async () => {
    await save(email);
    const { classId, personId, schoolId } = world.home;
    const send = () => world.as("mathTeacher", () => changeSchool(emailClass, { classId }));

    const both = await Promise.all([send(), send()]);

    expect(both.filter(({ status }) => status === "ready").length).toBeGreaterThan(0);

    await expect(send()).resolves.toMatchObject({ reason: "justSent", status: "refused" });

    const due = await takeDue();

    expect(due).toHaveLength(1);

    await Promise.all(due.map((work) => sendWayIn(work)));

    expect(sendEmail).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ to: email }));

    const [letter] = vi.mocked(sendEmail).mock.calls[0] ?? [];

    expect(letter?.htmlBody).toContain("https://schools.zoonk.com/email");
    expect(JSON.stringify(letter)).not.toContain("Ava");

    await expect(takeDue()).resolves.toStrictEqual([]);

    const row = foundRow(
      await world.within((client) => client.query.studentEmails.findFirst({ where: { personId } })),
    );

    await save("");
    await sendWayIn({ rowId: row.id, schoolId });

    expect(sendEmail).toHaveBeenCalledOnce();
  });
});
