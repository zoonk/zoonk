import { found, prisma } from "@zoonk/db";
import { userProgressFixture } from "@zoonk/testing/fixtures/progress";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { beforeEach, describe, expect, it } from "vitest";
import { mockGuestSession, mockSession, mockSessionFailure } from "../../_test-utils/mock-session";
import { getUserProgress } from "../../progress/get-user-progress";
import { getUserProgress as queryUserProgress } from "../../progress/progress-metrics";
import { readUserProgress } from "./user-progress";

const INSTANT = new Date("2026-07-12T12:00:00Z");

describe("persisted user progress request fact", () => {
  beforeEach(() => {
    mockSession(null);
  });

  it("returns the complete stored row only for the derived actor", async () => {
    const [owner, other] = await Promise.all([userFixture(), userFixture()]);

    const row = await userProgressFixture({
      currentEnergy: 60,
      lastActiveAt: INSTANT,
      totalBrainPower: 4321n,
      userId: owner.id,
    });

    const fact = await countDatabaseStatements(() => readUserProgress(owner.id));

    expect(fact.result).toStrictEqual(row);
    expect(fact.writes).toBe(0);
    await expect(readUserProgress(other.id)).resolves.toBeNull();

    mockSession(owner.id);

    await expect(getUserProgress()).resolves.toStrictEqual(row);

    mockSession(other.id);

    await expect(getUserProgress()).resolves.toBeNull();
  });

  it("keeps visitors query-free, lets a guest read their row, and propagates auth failures", async () => {
    const visitor = await countDatabaseStatements(getUserProgress);

    expect(visitor).toStrictEqual({ result: null, statements: 0, writes: 0 });

    const guest = await userFixture();
    const row = await userProgressFixture({ totalBrainPower: 10n, userId: guest.id });
    mockGuestSession(guest.id);

    await expect(getUserProgress()).resolves.toStrictEqual(row);

    const error = new Error("session unavailable");
    mockSessionFailure(error);

    await expect(getUserProgress()).rejects.toBe(error);
  });

  it("keeps the existing metrics and snapshot default fresh after a GET snapshot", async () => {
    const user = await userFixture();

    await userProgressFixture({
      currentEnergy: 60,
      lastActiveAt: INSTANT,
      totalBrainPower: 1000n,
      userId: user.id,
    });

    const display = await readUserProgress(user.id);

    await found(
      prisma.orm.public.UserProgress.where({ userId: user.id }).updateAll({
        currentEnergy: 80,
        totalBrainPower: 2000n,
      }),
    );

    const metrics = await countDatabaseStatements(() => queryUserProgress({ userId: user.id }));

    expect(display).toMatchObject({ currentEnergy: 60, totalBrainPower: 1000n });

    expect(metrics).toMatchObject({
      result: { currentEnergy: 80, totalBrainPower: 2000n },
      writes: 0,
    });
  });
});
