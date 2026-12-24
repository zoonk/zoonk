import { type TransactionClient, prisma } from "@zoonk/db";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { changeWorkingHours } from "../messages/change-working-hours";
import { lockCompany, shareCompany } from "../people/_utils/lock-company";
import { changeRole } from "../people/change-role";
import { makeGroup } from "../people/groups";
import { endStay, openStay } from "../people/stays";
import { openPerson } from "../results/see-person";
import { getNoticeVersion } from "../settings/notice-version";
import { markNoticeRead } from "../settings/own-notice";
import { type OwnCapability, type TeamsCapability } from "./define-teams-capability";
import { runOwnCapability } from "./run-own-capability";
import { runTeamsCapability } from "./run-teams-capability";
import { type SystemDb, systemDb } from "./system-db";

const AT_ONCE = 100;
/** Room for a busy machine: a change that waits is let go as soon as it does. */
const WHILE_HELD = { timeout: 12_000 };
const TO_REACH_IT = { timeout: 10_000 };
const NOTICE = { language: "en", version: getNoticeVersion(null), words: "What the company sees" };

/** A write that stays open until it's let go, as one that takes long does. */
async function holdOpen(write: (tx: TransactionClient) => Promise<unknown>) {
  const written = Promise.withResolvers<number>();
  const end = Promise.withResolvers<null>();

  const ended = prisma.$transaction(async (tx) => {
    await write(tx);
    const [backend] = await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`;
    written.resolve(backend?.pid ?? 0);
    await end.promise;
  }, WHILE_HELD);

  const pid = await Promise.race([written.promise, ended.then(() => 0)]);

  return {
    letGo: async () => {
      end.resolve(null);
      await ended;
    },
    pid,
  };
}

async function waitForBlockedBy(pid: number): Promise<void> {
  await vi.waitFor(async () => {
    const waiting = await prisma.$queryRaw<unknown[]>`
      SELECT 1 FROM pg_stat_activity AS backend
      WHERE ${pid}::int = ANY(pg_blocking_pids(backend.pid))`;

    expect(waiting).not.toHaveLength(0);
  }, TO_REACH_IT);
}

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

  /** `act` starts once `decide` is written and before it's saved, and what it answers after is returned. */
  const during = async <T>(
    decide: (given: { db: SystemDb; tx: TransactionClient }) => Promise<unknown>,
    act: () => Promise<T>,
  ): Promise<T> => {
    const { organizationId } = world;

    const deciding = await holdOpen(async (tx) => {
      await lockCompany(tx, organizationId);
      await decide({ db: systemDb(tx, organizationId), tx });
    });

    const acting = act();
    await Promise.race([acting, waitForBlockedBy(deciding.pid)]);
    await deciding.letGo();
    return acting;
  };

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
    const slow = await holdOpen((tx) => shareCompany(tx, world.organizationId));

    const answers = await world.as("victor", () =>
      Promise.all(
        Array.from({ length: AT_ONCE }, (_, index) =>
          runTeamsCapability({ company: world.organizationId, ...change(index) }),
        ),
      ),
    );

    await slow.letGo();

    expect(answers.filter(({ status }) => status !== "ready")).toStrictEqual([]);
  });
});
