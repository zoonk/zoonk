import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetMail } from "../_test-utils/reset-mail";
import { type Account, asAccount } from "../_test-utils/sign-in";
import { ready } from "../_test-utils/test-school";
import { changeSchool } from "../access/run-school-capability";
import { giveRole } from "../roles/staff-roles";
import { openSchool } from "../schools/open-school";
import { emailInvitations } from "./email-invitations";

const TOO_MANY = { reason: "tooManyEmails", status: "refused" };

/** A school anybody could open, and a way to email so many of its new people. */
async function openTyped(account: Account, name = "Oak School") {
  const act = <T>(run: () => Promise<T>) => asAccount(account, run);

  const opened = await act(() =>
    openSchool({
      from: "typed",
      isUniversity: false,
      key: randomUUID(),
      name,
      place: "US",
      timeZone: "America/Chicago",
      town: "Alder",
    }),
  );

  const schoolId = opened.status === "opened" ? opened.schoolId : "";

  const add = async (givenName = "Dear customer") => {
    const { personId } = await ready(
      act(() =>
        changeSchool(giveRole, { role: "counselor", schoolId, who: { familyName: "", givenName } }),
      ),
    );

    return { email: `${personId}@example.com`, personId };
  };

  const send = (people: { email: string; personId: string }[]) =>
    act(() => emailInvitations({ people, school: name, schoolId }));

  return { add, schoolId, send };
}

/** As if so many had gone already. */
const sentBefore = (schoolId: string, invitesEmailed: number) =>
  db.update(tables.schools).set({ invitesEmailed }).where(eq(tables.schools.id, schoolId));

const mails = () => vi.mocked(sendEmail).mock.calls.map(([mail]) => mail);

describe("invitations by email", () => {
  beforeEach(() => resetMail());

  it("stops a school nobody confirmed after a large staff, counting all its sender opened", async () => {
    const account = await userFixture({ name: "Rosa Lira" });
    const first = await openTyped(account);
    const second = await openTyped(account);
    const [one, ...others] = [await first.add(), await first.add(), await first.add()];
    const [two, three] = others;
    await sentBefore(first.schoolId, 150);
    await sentBefore(second.schoolId, 49);

    // Two at once are counted one after the other.
    const both = await Promise.all([one, two].map((person) => first.send(person ? [person] : [])));

    expect(both.map(({ status }) => status).toSorted()).toStrictEqual(["ready", "refused"]);
    expect(mails()).toHaveLength(1);

    await expect(second.send([await second.add()])).resolves.toStrictEqual(TOO_MANY);

    await db
      .update(tables.schools)
      .set({ confirmedAt: new Date() })
      .where(eq(tables.schools.id, first.schoolId));

    await expect(first.send(three ? [three] : [])).resolves.toMatchObject({ status: "ready" });
  });

  it("sends one email for a press that comes twice, and counts it once", async () => {
    const { add, schoolId, send } = await openTyped(await userFixture());
    const one = await add();
    const counted = () => db.query.schools.findFirst({ where: { id: schoolId } });

    const twice = await Promise.all([send([one]), send([one])]);

    expect(twice).toMatchObject(twice.map(() => ({ data: { sent: 1 }, status: "ready" })));
    expect(mails()).toHaveLength(1);
    await expect(counted()).resolves.toMatchObject({ invitesEmailed: 1 });

    // Written wrong, it goes to the right address at once.
    await expect(send([{ ...one, email: `right-${one.email}` }])).resolves.toMatchObject({
      data: { sent: 1 },
    });

    expect(mails()).toHaveLength(2);
  });

  it("leaves whoever's email didn't go still to invite", async () => {
    const { add, schoolId, send } = await openTyped(await userFixture());
    const one = await add();
    vi.mocked(sendEmail).mockRejectedValueOnce(new Error("The mailbox is full."));

    await expect(send([one])).resolves.toMatchObject({ data: { sent: 0 } });

    const key = () =>
      db.query.schoolKeys.findFirst({ where: { kind: "invitation", personId: one.personId } });

    await expect(key()).resolves.toMatchObject({ emailedAt: null, schoolId });
    await expect(send([one])).resolves.toMatchObject({ data: { sent: 1 } });
    await expect(key()).resolves.toMatchObject({ emailedAt: expect.any(Date) });
  });

  it("carries nothing typed for whoever gets it, and no address in a name", async () => {
    const account = await userFixture({ name: "Rosa Lira www.evil.example" });
    const { add, send } = await openTyped(account, "Your account at https://evil.example/unlock");
    await send([await add("Dear customer, call us")]);
    const [mail] = mails();
    const text = `${mail?.subject} ${mail?.htmlBody?.replaceAll(/href="[^"]*"/gu, "")}`;

    expect(text).toContain("Rosa Lira");
    expect(text).not.toContain("Dear customer");
    expect(text).not.toMatch(/evil\.example/u);
  });
});
