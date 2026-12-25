import { db, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { celebrateProgress } from "./celebrate-progress";

async function learnerAt(brainPower: number) {
  const user = await userFixture();

  await db
    .insert(tables.userProgress)
    .values({ currentEnergy: 80.5, totalBrainPower: BigInt(brainPower), userId: user.id });

  return user;
}

describe(celebrateProgress, () => {
  it("records the belt the work crossed and celebrates it with the level and Energy it reached", async () => {
    const user = await learnerAt(2510);

    const celebration = await celebrateProgress({
      progress: {
        brainPower: { after: 2510, before: 2490 },
        energy: { after: 80.5, before: 79.9 },
      },
      userId: user.id,
    });

    expect(celebration).toMatchObject({
      ceremony: { key: "yellow", kind: "belt", shownAt: null },
      reached: { energy: 80, level: { brainPower: 2510, color: "yellow", level: 1 } },
    });

    await expect(
      db.query.milestones.findMany({
        columns: { key: true, kind: true },
        where: { userId: user.id },
      }),
    ).resolves.toStrictEqual([{ key: "yellow", kind: "belt" }]);
  });

  it("never counts what other work added meanwhile, such as another tab's", async () => {
    const user = await learnerAt(300);

    const celebration = await celebrateProgress({
      progress: { brainPower: { after: 248, before: 246 }, energy: { after: 80.5, before: 80.4 } },
      userId: user.id,
    });

    expect(celebration.reached).toStrictEqual({ energy: null, level: null });
  });

  it("records the work's belt before its day settles, so a day that fails keeps it", async () => {
    const user = await learnerAt(2510);

    await expect(
      celebrateProgress({
        progress: {
          brainPower: { after: 2510, before: 2490 },
          energy: { after: 80.5, before: 80.4 },
        },
        settleDay: () => Promise.reject(new Error("The missions couldn't settle")),
        userId: user.id,
      }),
    ).rejects.toThrow("The missions couldn't settle");

    await expect(
      db.query.milestones.findMany({ columns: { key: true }, where: { userId: user.id } }),
    ).resolves.toStrictEqual([{ key: "yellow" }]);
  });

  it("reaches nothing on a repeat, and still opens a milestone not shown yet", async () => {
    const user = await learnerAt(2510);
    await db.insert(tables.milestones).values({ key: "yellow", kind: "belt", userId: user.id });

    await expect(celebrateProgress({ progress: null, userId: user.id })).resolves.toMatchObject({
      ceremony: { key: "yellow", kind: "belt" },
      reached: { energy: null, level: null },
    });
  });
});
