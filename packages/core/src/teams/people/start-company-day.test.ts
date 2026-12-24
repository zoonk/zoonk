import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { beforeEach, describe, expect, it } from "vitest";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { giveToday, listTeamsCompanies, movePeopleToday } from "./start-company-day";

const NOW = new Date("2027-04-10T06:00:00.000Z");
const TODAY = new Date("2027-04-10");

describe("a new day at a company", () => {
  let world: TeamsWorld;

  beforeEach(async () => {
    world = await makeTeamsWorld();

    await prisma.subscription.create({
      data: {
        periodStart: new Date("2026-03-01"),
        plan: "teams",
        provider: "zoonk",
        referenceId: world.organizationId,
        status: "active",
      },
    });
  });

  const day = () => ({ now: NOW, organizationId: world.organizationId });

  const find = (persona: Persona) =>
    world.db.teamsPerson.findFirstOrThrow({
      include: { stays: true },
      where: { id: world.people[persona].id },
    });

  it("lets in whose first day it is, ends whose last one passed, and brings back whoever was away", async () => {
    const { db, people } = world;

    await db.teamsPerson.updateMany({
      data: { approvedAt: TODAY, firstDay: TODAY },
      where: { id: people.waiting.id },
    });

    await db.teamsPerson.updateMany({
      data: { leavesOn: new Date("2027-04-09") },
      where: { id: people.noah.id },
    });

    await db.teamsPerson.updateMany({
      data: { awayFrom: new Date("2027-04-01"), awayUntil: TODAY },
      where: { id: people.nina.id },
    });

    await expect(movePeopleToday(day())).resolves.toBe(true);
    await expect(movePeopleToday(day())).resolves.toBe(false);

    const [waiting, noah, nina] = await Promise.all([find("waiting"), find("noah"), find("nina")]);

    expect(waiting.stays).toMatchObject([{ fromDay: TODAY, toDay: null }]);
    expect(noah).toMatchObject({ leavesOn: null, leftOn: new Date("2027-04-09") });
    expect(noah.stays).toMatchObject([{ toDay: new Date("2027-04-09") }]);
    expect(nina).toMatchObject({ awayFrom: null, awayUntil: null });
  });

  it("forgets what somebody did there 30 days after they left, and not what they did elsewhere", async () => {
    const elsewhere = await makeTeamsWorld();
    const { former, nina } = world.people;

    await prisma.practiceRun.createMany({
      data: [
        { organizationId: world.organizationId, userId: former.userId },
        { organizationId: world.organizationId, userId: nina.userId },
        { organizationId: elsewhere.organizationId, userId: former.userId },
      ].map((run) => ({ ...run, channel: "chat" as const, id: randomUUID(), page: {} })),
    });

    const runs = () =>
      prisma.practiceRun.findMany({
        orderBy: { createdAt: "asc" },
        select: { organizationId: true, userId: true },
        where: { userId: { in: [former.userId, nina.userId] } },
      });

    await movePeopleToday({ ...day(), now: new Date("2026-12-20T06:00:00.000Z") });

    await expect(runs()).resolves.toHaveLength(3);

    await movePeopleToday(day());

    await expect(runs()).resolves.toStrictEqual(
      expect.arrayContaining([
        { organizationId: world.organizationId, userId: nina.userId },
        { organizationId: elsewhere.organizationId, userId: former.userId },
      ]),
    );

    await expect(runs()).resolves.toHaveLength(2);
  });

  it("gives next year's round, and nothing once the plan ended", async () => {
    const { db, lifting, organizationId, people } = world;

    await db.teamsAssignment.updateMany({
      data: { everyMonths: 12 },
      where: { id: lifting.assignmentId },
    });

    await db.teamsWork.updateMany({
      data: { doneOn: new Date("2026-04-20"), startedOn: new Date("2026-04-20") },
      where: { assignmentId: lifting.assignmentId },
    });

    const rounds = () => db.teamsWork.findMany({ where: { personId: people.carla.id, round: 2 } });

    const plan = { plan: "teams", referenceId: organizationId };

    await prisma.subscription.updateMany({ data: { endedAt: TODAY }, where: plan });

    await expect(giveToday({ ...day(), after: null })).resolves.toBeNull();
    await expect(rounds()).resolves.toStrictEqual([]);

    await prisma.subscription.updateMany({ data: { endedAt: null }, where: plan });

    await expect(giveToday({ ...day(), after: null })).resolves.toBeNull();
    await expect(rounds()).resolves.toMatchObject([{ dueOn: new Date("2027-04-20") }]);
  });

  it("isn't for a company its owner closed", async () => {
    await expect(listTeamsCompanies()).resolves.toContain(world.organizationId);

    await world.db.teamsCompany.updateMany({ data: { closedAt: NOW }, where: {} });

    await expect(listTeamsCompanies()).resolves.not.toContain(world.organizationId);
  });
});
