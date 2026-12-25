import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { goalUnderstandingFixture } from "@zoonk/testing/fixtures/goal-understandings";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { normalizeString } from "@zoonk/utils/string";
import { describe, expect, it } from "vitest";
import { findCachedUnderstanding } from "./understanding-cache";

const RESULT = {
  goals: [
    {
      countryDependent: false,
      kind: "exam",
      subject: "ENEM",
      subjectIsDiscipline: false,
      title: "Pass the ENEM",
    },
  ],
  route: "goals",
} as const;

async function readCached({ goal, userId }: { goal: string; userId: string }) {
  return findCachedUnderstanding({
    language: "en",
    normalizedPrompt: normalizeString(goal),
    now: new Date(),
    userId,
  });
}

describe(findCachedUnderstanding, () => {
  it("rereads words whose cached reading predates discipline classification", async () => {
    const user = await userFixture();
    const goal = "Learn civil engineering";

    await goalUnderstandingFixture({
      goal,
      result: {
        goals: [
          { countryDependent: false, kind: "learn", subject: "Civil engineering", title: goal },
        ],
        route: "goals",
      },
      userId: user.id,
    });

    await expect(readCached({ goal, userId: user.id })).resolves.toBeNull();
  });

  it("never gives another learner a reading of the same words, and goes away with its learner", async () => {
    const [user, other] = await Promise.all([userFixture(), userFixture()]);
    const goal = `pass the enem for medicine at ufmg ${randomUUID()}`;
    const row = await goalUnderstandingFixture({ goal, result: RESULT, userId: user.id });

    await expect(readCached({ goal, userId: other.id })).resolves.toBeNull();

    await db.delete(tables.users).where(eq(tables.users.id, user.id));

    await expect(
      db.query.goalUnderstandings.findFirst({ where: { id: row.id } }),
    ).resolves.toBeUndefined();
  });

  it("ignores a cached reading with no question", async () => {
    const user = await userFixture();
    const goal = `write my essay ${randomUUID()}`;

    await goalUnderstandingFixture({
      goal,
      result: { route: "unclear", unclearReason: "task" },
      userId: user.id,
    });

    await expect(readCached({ goal, userId: user.id })).resolves.toBeNull();
  });

  it("reuses today's reading whatever prompt version wrote it", async () => {
    const user = await userFixture();
    const goal = `pass the enem ${randomUUID()}`;
    const row = await goalUnderstandingFixture({ goal, result: RESULT, userId: user.id });

    await db
      .update(tables.goalUnderstandings)
      .set({ promptVersion: "000000000000" })
      .where(eq(tables.goalUnderstandings.id, row.id));

    await expect(readCached({ goal, userId: user.id })).resolves.toMatchObject({
      goals: [{ title: "Pass the ENEM" }],
    });
  });

  it("reads the words again after a day, when relative dates mean something else", async () => {
    const user = await userFixture();
    const goal = `pass the enem ${randomUUID()}`;
    const row = await goalUnderstandingFixture({ goal, result: RESULT, userId: user.id });

    await db
      .update(tables.goalUnderstandings)
      .set({ generatedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000) })
      .where(eq(tables.goalUnderstandings.id, row.id));

    await expect(readCached({ goal, userId: user.id })).resolves.toBeNull();
  });
});
