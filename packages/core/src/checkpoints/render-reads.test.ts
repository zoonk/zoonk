import { db, eq, tables } from "@zoonk/db";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { SESSION_NOW, reachedFightFixture } from "../sessions/_test-utils/session-goal";
import { getChallenge } from "./get-challenge";
import { getCheckpoint } from "./get-checkpoint";
import { startChallenge } from "./start-challenge";

describe("checkpoint render reads", () => {
  it("reads the due challenge before a session exists and the saved checkpoint without writing", async () => {
    freezeClock();
    vi.setSystemTime(SESSION_NOW);
    const { boss, goal } = await reachedFightFixture();

    const counts = await countDatabaseStatements(() => getChallenge({ planItemId: boss.id }));

    expect(counts.writes).toBe(0);
    expect(counts.result.status).toBe("ready");

    await expect(
      db.$count(tables.studySessions, eq(tables.studySessions.goalId, goal.id)),
    ).resolves.toBe(0);

    const started = await startChallenge({ input: { afterWriting: true }, planItemId: boss.id });

    if (started.status !== "ready") {
      throw new Error(`Expected a started challenge, got ${started.status}`);
    }

    const { blockId } = started.destination;
    const saved = await countDatabaseStatements(() => getCheckpoint(blockId));

    expect(saved.writes).toBe(0);
    expect(saved.result.status).toBe("ready");
  });
});
