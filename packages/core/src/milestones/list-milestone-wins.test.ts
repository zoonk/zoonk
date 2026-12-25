import { db, tables } from "@zoonk/db";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { listCurrentUserMilestoneWins } from "./list-milestone-wins";

describe(listCurrentUserMilestoneWins, () => {
  it("pages equal-time receipts without repeats and resolves titles only from the learner's ledger", async () => {
    const [owner, stranger] = await Promise.all([userFixture(), userFixture()]);
    const earnedAt = new Date("2026-01-01T10:00:00.000Z");
    const planItemId = crypto.randomUUID();
    const untitledPlanItemId = crypto.randomUUID();

    const keys = [
      planItemId,
      untitledPlanItemId,
      ...Array.from({ length: 29 }, () => crypto.randomUUID()),
    ];

    const [wins] = await Promise.all([
      db
        .insert(tables.milestones)
        .values(
          keys.map((id) => ({
            earnedAt,
            key: `trapHunter:${id}`,
            kind: "badge" as const,
            userId: owner.id,
          })),
        )
        .returning(),
      db.insert(tables.milestones).values([
        { earnedAt, key: "otherBadge", kind: "badge", userId: owner.id },
        { earnedAt, key: `trapHunter:${planItemId}`, kind: "badge", userId: stranger.id },
      ]),
      learningEventFixture({
        contentIds: { planItemId: untitledPlanItemId },
        endedAt: earnedAt,
        kind: "checkpoint",
        lessonKind: "boss",
        titleSnapshot: "",
        userId: owner.id,
      }),
      learningEventFixture({
        contentIds: { planItemId },
        endedAt: earnedAt,
        kind: "checkpoint",
        lessonKind: "finalBoss",
        titleSnapshot: "The final challenge",
        userId: owner.id,
      }),
      learningEventFixture({
        contentIds: { planItemId },
        endedAt: earnedAt,
        kind: "checkpoint",
        lessonKind: "boss",
        titleSnapshot: "Another learner's title",
        userId: stranger.id,
      }),
    ]);

    mockSession(owner.id);

    const first = await listCurrentUserMilestoneWins();

    if (first.status !== "ready" || !first.page.nextCursor) {
      throw new Error("Expected another page");
    }

    const second = await listCurrentUserMilestoneWins({ cursor: first.page.nextCursor });

    if (second.status !== "ready") {
      throw new Error(second.status);
    }

    expect(first.page.wins).toHaveLength(30);
    expect(second.page.nextCursor).toBeNull();

    const all = [...first.page.wins, ...second.page.wins];

    expect(all.map(({ id }) => id)).toStrictEqual(
      wins
        .map(({ id }) => id)
        .toSorted()
        .toReversed(),
    );

    expect(all.find(({ title }) => title !== null)).toMatchObject({
      earnedAt: earnedAt.toISOString(),
      kind: "finalBoss",
      title: "The final challenge",
    });

    const untitledWin = wins.find(({ key }) => key === `trapHunter:${untitledPlanItemId}`);

    expect(all.find(({ id }) => id === untitledWin?.id)).toMatchObject({
      kind: "boss",
      title: null,
    });

    expect(all.filter(({ title }) => title !== null)).toHaveLength(1);

    await expect(listCurrentUserMilestoneWins({ cursor: "bad" })).resolves.toStrictEqual({
      status: "invalidCursor",
    });
  });
});
