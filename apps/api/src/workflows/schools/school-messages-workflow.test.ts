import { randomUUID } from "node:crypto";
import { workInSchool } from "@zoonk/core/schools/access/work-in-school";
import { prisma } from "@zoonk/db";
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

  await prisma.school.create({
    data: {
      confirmedAt: new Date(),
      id: schoolId,
      name: "Riverbend School",
      place: "US",
      timeZone: "UTC",
    },
  });

  await prisma.subscription.create({
    data: {
      periodEnd: new Date("2099-01-01"),
      periodStart: new Date("2026-01-01"),
      plan: "schoolAndLessons",
      provider: "stripe",
      referenceId: schoolId,
      status: "active",
    },
  });

  await workInSchool(schoolId, async ({ db }) => {
    await db.schoolPerson.createMany({
      data: [
        { givenName: "Ava", id: ids.child, searchName: "ava" },
        { givenName: "Maya", id: ids.mother, searchName: "maya" },
        { givenName: "Rita", id: ids.office, searchName: "rita" },
      ],
    });

    await db.schoolRole.create({
      data: {
        personId: ids.office,
        reach: "school",
        role: "office",
        startsAt: new Date("2026-01-01"),
      },
    });

    await db.guardian.create({
      data: {
        adultId: ids.mother,
        childId: ids.child,
        getsMessages: true,
        maySee: true,
        relation: "mother",
      },
    });

    await db.contact.create({ data: { address: mother, channel: "email", personId: ids.mother } });

    await db.absence.create({
      data: {
        day: today,
        id: ids.absence,
        personId: ids.child,
        state: "asked",
        story: [{ at: new Date().toISOString(), personId: null, step: "away" }],
      },
    });

    await db.schoolDue.create({
      data: { dueAt: new Date(), kind: "tellAbsence", rowId: ids.absence },
    });
  });

  await prisma.schoolLogin.create({ data: { personId: ids.office, schoolId, userId: rita.id } });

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

    await workInSchool(schoolId, async ({ db }) => {
      const at = new Date();

      await db.absence.update({
        data: {
          state: "alarm",
          story: [{ at: at.toISOString(), personId: ids.mother, step: "alarm" }],
        },
        where: { id: ids.absence },
      });

      await db.schoolDue.create({ data: { dueAt: at, kind: "raiseAlarm", rowId: ids.absence } });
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

    await workInSchool(schoolId, ({ db }) =>
      db.schoolDue.create({ data: { dueAt: new Date(), kind: "tellWords", rowId: ids.absence } }),
    );

    await Promise.all([schoolMessagesWorkflow(), schoolMessagesWorkflow()]);
    await schoolMessagesWorkflow();

    expect(emailsTo(office)).toMatchObject([{ subject: "A family wrote about an absence" }]);
    expect(JSON.stringify(emailsTo(office))).not.toContain("Ava");
    expect(emailsTo(mother)).toHaveLength(1);
  });
});
