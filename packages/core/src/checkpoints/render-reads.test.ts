import { countRows, found, prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import {
  SESSION_NOW,
  checkpointItemFixture,
  sessionGoalFixture,
} from "../sessions/_test-utils/session-goal";
import { getChallenge } from "./get-challenge";
import { getCheckpoint } from "./get-checkpoint";
import { startChallenge } from "./start-challenge";

describe("checkpoint render reads", () => {
  it("reads the due challenge before a session exists and the saved checkpoint without writing", async () => {
    freezeClock();
    vi.setSystemTime(SESSION_NOW);
    const user = await userFixture();
    const fixture = await sessionGoalFixture({ lessons: 3, userId: user.id });
    const [first, second, third] = fixture.planItems;

    await prisma.orm.public.PlanItem.where((row) =>
      row.id.in([first!.id, second!.id]),
    ).updateAndCount({ status: "done" });

    await found(
      prisma.orm.public.PlanItem.where({ id: third!.id }).updateAll({ position: 5, stage: 2 }),
    );

    const boss = await checkpointItemFixture({
      kind: "boss",
      planId: fixture.plan.id,
      position: 2,
    });

    mockSession(user.id);

    const counts = await countDatabaseStatements(() =>
      getChallenge({ input: {}, planItemId: boss.id }),
    );

    expect(counts.writes).toBe(0);
    expect(counts.result.status).toBe("ready");

    await expect(
      countRows(prisma.orm.public.StudySession.where({ goalId: fixture.goal.id })),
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
