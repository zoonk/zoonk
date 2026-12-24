import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setAiPrice } from "../_test-utils/company-learner";
import { findCovers } from "../teams/cover/find-covers";

describe("what asking for a company costs whoever works at none", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  // Every lesson start and every page of every learner asks, and each empty relation would be one more.
  it("is one read", async () => {
    setAiPrice();
    const { id: userId } = await userFixture();

    const { result, statements } = await countDatabaseStatements(() =>
      findCovers(prisma, { now: new Date(), userId }),
    );

    expect(result).toStrictEqual([]);
    expect(statements).toBe(1);
  });
});
