import { db, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { getBeltLevel } from "./get-belt-level";

describe("authenticated users", () => {
  it("returns belt level when user has progress record", async () => {
    const user = await signInLearner();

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
    const user = await signInLearner();

    await db.insert(tables.userProgress).values({ totalBrainPower: BigInt(0), userId: user.id });

    const result = await getBeltLevel();

    expect(result).toBeNull();
  });
});
