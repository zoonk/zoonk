import { randomUUID } from "node:crypto";
import { workInSchool } from "@zoonk/core/schools/access/work-in-school";
import { prisma } from "@zoonk/db";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, describe, expect, it, vi } from "vitest";
import { schoolAsksWorkflow } from "./school-asks-workflow";

const sent = vi.hoisted(() => vi.fn<(email: { htmlBody?: string; to: string }) => unknown>());

vi.mock("@zoonk/mailer", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  sendEmail: async (email: { htmlBody?: string; to: string }) => {
    sent(email);
    return { data: new Response(), error: null };
  },
}));

/** A school whose counselor answers first and whose principal is next. */
async function schoolWithAsk() {
  const [{ id }, ines, dana] = await Promise.all([
    organizationFixture({ kind: "school" }),
    userFixture(),
    userFixture(),
  ]);

  const ids = { ask: randomUUID(), dana: randomUUID(), ines: randomUUID(), student: randomUUID() };

  await prisma.school.create({
    data: {
      confirmedAt: new Date(),
      id,
      name: "Riverbend School",
      place: "US",
      settings: { helperMinutes: 10, helpers: [ids.ines, ids.dana] },
      timeZone: "America/Los_Angeles",
    },
  });

  await workInSchool(id, async ({ db }) => {
    await db.schoolPerson.createMany({
      data: [
        { givenName: "Ava", id: ids.student, searchName: "ava" },
        { givenName: "Ines", id: ids.ines, searchName: "ines" },
        { givenName: "Dana", id: ids.dana, searchName: "dana" },
      ],
    });

    await db.schoolRole.createMany({
      data: [ids.ines, ids.dana].map((personId) => ({
        personId,
        reach: "school" as const,
        role: "counselor",
        startsAt: new Date("2026-01-01"),
      })),
    });

    await db.concern.create({
      data: { id: ids.ask, personId: ids.student, seen: [], why: "askedForPerson" },
    });

    await db.schoolDue.create({ data: { dueAt: new Date(), kind: "tellHelpers", rowId: ids.ask } });
  });

  await prisma.schoolLogin.createMany({
    data: [
      { personId: ids.ines, schoolId: id, userId: ines.id },
      { personId: ids.dana, schoolId: id, userId: dana.id },
    ],
  });

  const addresses = () =>
    sent.mock.calls.map(([{ to }]) => to).filter((to) => to === ines.email || to === dana.email);

  return { addresses, dana, ines, schoolId: id };
}

describe(schoolAsksWorkflow, () => {
  afterEach(() => sent.mockClear());

  it("writes to the first person at once and to the next when the minutes run out, naming nobody", async () => {
    const { addresses, dana, ines, schoolId } = await schoolWithAsk();

    await Promise.all([schoolAsksWorkflow(), schoolAsksWorkflow()]);

    expect(addresses()).toStrictEqual([ines.email]);

    const html = sent.mock.calls.map(([{ htmlBody }]) => htmlBody).join("");

    expect(html).toContain("Riverbend School");
    expect(html).not.toContain("Ava");

    const past = new Date(Date.now() - 11 * 60_000);

    await workInSchool(schoolId, async ({ db }) => {
      await db.concern.updateMany({ data: { createdAt: past } });
      await db.schoolDue.updateMany({ data: { dueAt: past } });
    });

    await schoolAsksWorkflow();

    expect(addresses()).toStrictEqual([ines.email, dana.email]);
  });
});
