import { randomUUID } from "node:crypto";
import { workInSchool } from "@zoonk/core/schools/access/work-in-school";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, describe, expect, it, vi } from "vitest";
import { schoolMessagesWorkflow } from "./school-messages-workflow";

type Email = { htmlBody: string; reference?: string; subject: string; to: string };

const sent = vi.hoisted(() => vi.fn<(email: Email) => unknown>());

vi.mock("@zoonk/mailer", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  sendEmail: async (email: Email) => {
    sent(email);
    return { data: new Response(), error: null };
  },
}));

const emailsTo = (address: string) =>
  sent.mock.calls.flatMap(([email]) => (email.to === address ? [email] : []));

/** A child nobody explained, whose mother has an email here, and an office that answers for the school. */
async function schoolWithAbsence() {
  const [{ id: schoolId }, rita] = await Promise.all([
    organizationFixture({ kind: "school" }),
    userFixture(),
  ]);

  const ids = {
    absence: randomUUID(),
    child: randomUUID(),
    mother: randomUUID(),
    office: randomUUID(),
  };

  const mother = `mother-${ids.mother}@example.com`;
  const today = new Date(new Date().toISOString().slice(0, "YYYY-MM-DD".length));

  await db
    .insert(tables.schools)
    .values({
      confirmedAt: new Date(),
      id: schoolId,
      name: "Riverbend School",
      place: "US",
      timeZone: "UTC",
    });

  await db
    .insert(tables.subscriptions)
    .values({
      periodEnd: new Date("2099-01-01"),
      periodStart: new Date("2026-01-01"),
      plan: "schoolAndLessons",
      provider: "stripe",
      referenceId: schoolId,
      startedAt: new Date("2026-01-01"),
      status: "active",
    });

  await workInSchool(schoolId, async ({ db: client }) => {
    await client.insert(tables.schoolPeople).values([
      { givenName: "Ava", id: ids.child, searchName: "ava" },
      { givenName: "Maya", id: ids.mother, searchName: "maya" },
      { givenName: "Rita", id: ids.office, searchName: "rita" },
    ]);

    await client
      .insert(tables.schoolRoles)
      .values({
        personId: ids.office,
        reach: "school",
        role: "office",
        startsAt: new Date("2026-01-01"),
      });

    await client
      .insert(tables.guardians)
      .values({
        adultId: ids.mother,
        childId: ids.child,
        getsMessages: true,
        maySee: true,
        relation: "mother",
      });

    await client
      .insert(tables.contacts)
      .values({ address: mother, channel: "email", personId: ids.mother });

    await client
      .insert(tables.absences)
      .values({
        day: today,
        id: ids.absence,
        personId: ids.child,
        state: "asked",
        story: [{ at: new Date().toISOString(), personId: null, step: "away" }],
      });

    await client
      .insert(tables.schoolDues)
      .values({ dueAt: new Date(), kind: "tellAbsence", rowId: ids.absence });
  });

  await db.insert(tables.schoolLogins).values({ personId: ids.office, schoolId, userId: rita.id });

  return { ids, mother, office: rita.email, schoolId };
}

describe(schoolMessagesWorkflow, () => {
  afterEach(() => sent.mockClear());

  it("asks the family once however many runs look, then tells the office when they didn't know", async () => {
    const { ids, mother, office, schoolId } = await schoolWithAbsence();

    await Promise.all([schoolMessagesWorkflow(), schoolMessagesWorkflow()]);
    await schoolMessagesWorkflow();

    expect(emailsTo(mother)).toMatchObject([{ subject: "Ava isn’t at school today." }]);
    expect(emailsTo(office)).toStrictEqual([]);

    await workInSchool(schoolId, async ({ db: client }) => {
      const at = new Date();

      await client
        .update(tables.absences)
        .set({
          state: "alarm",
          story: [{ at: at.toISOString(), personId: ids.mother, step: "alarm" }],
        })
        .where(eq(tables.absences.id, ids.absence));

      await client
        .insert(tables.schoolDues)
        .values({ dueAt: at, kind: "raiseAlarm", rowId: ids.absence });
    });

    await schoolMessagesWorkflow();

    const [alarm] = emailsTo(office);

    expect(emailsTo(office)).toHaveLength(1);
    // An inbox may be read over a shoulder, so the child is named only on the page.
    expect(JSON.stringify(alarm)).not.toContain("Ava");
    expect(emailsTo(mother)).toHaveLength(1);
  });

  it("emails the office once that a family wrote, without saying about whom", async () => {
    const { ids, mother, office, schoolId } = await schoolWithAbsence();
    await schoolMessagesWorkflow();

    await workInSchool(schoolId, ({ db: client }) =>
      client
        .insert(tables.schoolDues)
        .values({ dueAt: new Date(), kind: "tellWords", rowId: ids.absence })
        .returning()
        .then(foundRow),
    );

    await Promise.all([schoolMessagesWorkflow(), schoolMessagesWorkflow()]);
    await schoolMessagesWorkflow();

    expect(emailsTo(office)).toMatchObject([{ subject: "A family wrote about an absence" }]);
    expect(JSON.stringify(emailsTo(office))).not.toContain("Ava");
    expect(emailsTo(mother)).toHaveLength(1);
  });
});
