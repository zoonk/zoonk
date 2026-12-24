import { type TransactionClient, prisma } from "@zoonk/db";
import { beforeAll, describe, expect, it } from "vitest";
import { holdLock } from "../../_test-utils/learner-lock";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { actWhileDeciding } from "../_test-utils/while-deciding";
import { changeWorkingHours } from "../messages/change-working-hours";
import { shareCompany } from "../people/_utils/lock-company";
import { changeRole } from "../people/change-role";
import { makeGroup } from "../people/groups";
import { endStay, openStay } from "../people/stays";
import { openPerson } from "../results/see-person";
import { getNoticeVersion } from "../settings/notice-version";
import { markNoticeRead } from "../settings/own-notice";
import { type OwnCapability, type TeamsCapability } from "./define-teams-capability";
import { runOwnCapability } from "./run-own-capability";
import { runTeamsCapability } from "./run-teams-capability";
import { type SystemDb } from "./system-db";

const AT_ONCE = 100;
const NOTICE = { language: "en", version: getNoticeVersion(null), words: "What the company sees" };

describe("a change on its way while somebody decides who may do what", () => {
  let world: TeamsWorld;

  beforeAll(async () => {
    world = await makeTeamsWorld();
  });

  // In capitals it's the same company, and it's held the same.
  const written = () => world.organizationId.toUpperCase();

  const run = (capability: TeamsCapability, sent: object, persona: Persona) =>
    world.as(persona, () => runTeamsCapability({ capability, company: written(), sent }));

  const runOwn = (capability: OwnCapability, sent: object, persona: Persona) =>
    world.as(persona, () => runOwnCapability({ capability, company: written(), sent }));

  const during = <T>(
    decide: (given: { db: SystemDb; tx: TransactionClient }) => Promise<unknown>,
    act: () => Promise<T>,
  ): Promise<T> => actWhileDeciding({ act, decide, organizationId: world.organizationId });

  const setRole = (persona: Persona, role: "learns" | "owns" | "runs") => ({
    data: { role },
    where: { id: world.people[persona].id },
  });

  const takeOut =
    (persona: Persona) =>
    ({ tx }: { tx: TransactionClient }) =>
      endStay(tx, {
        now: new Date(),
        organizationId: world.organizationId,
        personId: world.people[persona].id,
      });

  const bringBack = (persona: Persona) =>
    prisma.$transaction((tx) =>
      openStay(tx, {
        now: new Date(),
        organizationId: world.organizationId,
        personId: world.people[persona].id,
      }),
    );

  it("isn't made by somebody who stopped being an owner, an owner least of all", async () => {
    const { marcus, maya } = world.people;
    const makeOwner = () => run(changeRole, { personId: marcus.id, role: "owns" }, "maya");

    await world.db.teamsPerson.updateMany(setRole("maya", "owns"));

    await expect(
      during(({ db }) => db.teamsPerson.updateMany(setRole("maya", "learns")), makeOwner),
    ).resolves.toStrictEqual({ status: "forbidden" });

    await world.db.teamsPerson.updateMany(setRole("maya", "owns"));

    await expect(
      during(
        ({ db }) => db.teamsPerson.updateMany(setRole("maya", "learns")),
        () => run(makeGroup, { name: "Night shift" }, "maya"),
      ),
    ).resolves.toStrictEqual({ status: "forbidden" });

    await world.db.teamsPerson.updateMany(setRole("maya", "owns"));

    await expect(during(takeOut("maya"), makeOwner)).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      world.db.teamsPerson.count({ where: { id: { in: [marcus.id, maya.id] }, role: "owns" } }),
    ).resolves.toBe(0);

    await expect(world.db.teamsGroup.count({ where: { name: "Night shift" } })).resolves.toBe(0);
  });

  it("isn't made by somebody taken off the list", async () => {
    await bringBack("maya");
    await world.db.teamsPerson.updateMany(setRole("maya", "runs"));

    await expect(
      during(takeOut("maya"), () => run(makeGroup, { name: "Night shift" }, "maya")),
    ).resolves.toStrictEqual({ status: "notFound" });
  });

  it("saves nothing of their own for somebody taken off the list", async () => {
    await expect(
      during(takeOut("noah"), () => runOwn(markNoticeRead, NOTICE, "noah")),
    ).resolves.toStrictEqual({ status: "notFound" });
  });

  it("opens nobody of a team they stopped leading", async () => {
    const { carla, elena } = world.people;

    await expect(
      during(
        ({ db }) =>
          db.teamsGroupPerson.updateMany({ data: { leads: false }, where: { personId: elena.id } }),
        () => run(openPerson, { personId: carla.id }, "elena"),
      ),
    ).resolves.toStrictEqual({ status: "forbidden" });
  });

  it("goes on when it's about their own things and they stay", async () => {
    await expect(
      during(takeOut("priya"), () => runOwn(markNoticeRead, NOTICE, "nina")),
    ).resolves.toMatchObject({ status: "ready" });
  });
});

describe("changes that leave who may do what alone", () => {
  it("run side by side, a hundred at once and on the same setting too", async () => {
    const world = await makeTeamsWorld();
    const hours = { days: [1, 2, 3], from: "08:00", to: "16:00" };

    const change = (index: number) =>
      index % 2 === 0
        ? { capability: makeGroup, sent: { name: `Shop ${index}` } }
        : { capability: changeWorkingHours, sent: { groupId: null, hours } };

    // One that never ends while they run.
    const slow = holdLock({ lock: (tx) => shareCompany(tx, world.organizationId) });
    await slow.pid;

    const answers = await world.as("victor", () =>
      Promise.all(
        Array.from({ length: AT_ONCE }, (_, index) =>
          runTeamsCapability({ company: world.organizationId, ...change(index) }),
        ),
      ),
    );

    slow.release();
    await slow.done;

    expect(answers.filter(({ status }) => status !== "ready")).toStrictEqual([]);
  });
});
