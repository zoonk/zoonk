import { db, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getBeltLevel } from "./get-belt-level";

describe("authenticated users", () => {
  it("returns belt level when user has progress record", async () => {
    const user = await userFixture();
    mockSession(user.id);

    await db
      .insert(tables.userProgress)
      .values({ totalBrainPower: BigInt(15_000), userId: user.id });

    const result = await getBeltLevel();

    expect(result).toStrictEqual({
      bpPerLevel: 1000,
      bpToNextLevel: 500,
      color: "orange",
      isMaxLevel: false,
      level: 8,
      nextBelt: { brainPowerToGo: 2500, color: "green", startBrainPower: 17_500 },
      progressInLevel: 500,
      totalBrainPower: 15_000,
    });
  });

  it("returns null for zeroed placeholder progress", async () => {
    const user = await userFixture();
    mockSession(user.id);

    await db.insert(tables.userProgress).values({ totalBrainPower: BigInt(0), userId: user.id });

    const result = await getBeltLevel();

    expect(result).toBeNull();
  });
});
