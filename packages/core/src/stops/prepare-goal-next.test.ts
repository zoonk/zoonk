import { db, eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { PATH_NOW, PATH_ZONE, pathGoalFixture, pick } from "./_test-utils/path-goal";
import { prepareGoalNext } from "./prepare-goal-next";

describe(prepareGoalNext, () => {
  it("asks for the next lessons once they aren't outlined, and answers with what's next otherwise", async () => {
    freezeClock();
    vi.setSystemTime(PATH_NOW);
    const { goal, items, lessons, plan } = await pathGoalFixture();
    const input = { goalId: goal.id, timeZone: PATH_ZONE };

    await expect(prepareGoalNext(input)).resolves.toMatchObject({
      next: { nextKey: `lesson:${pick(lessons, 0).id}`, status: "study" },
      status: "ready",
    });

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toMatchObject({ lessonsAskedAt: null });

    await db
      .update(tables.planItems)
      .set({ lessonId: null })
      .where(eq(tables.planItems.id, pick(items, 0).id));

    await expect(prepareGoalNext(input)).resolves.toStrictEqual({
      guest: false,
      lessonsAskedAt: PATH_NOW.getTime(),
      status: "needed",
      userId: goal.userId,
    });

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toMatchObject({ lessonsAskedAt: PATH_NOW });

    const other = await userFixture();

    mockSession(other.id);

    await expect(prepareGoalNext(input)).resolves.toStrictEqual({ status: "notFound" });
  });

  it("gives every request the ask that's being worked on, and a new one once nobody is", async () => {
    freezeClock();
    vi.setSystemTime(PATH_NOW);
    const { goal, items } = await pathGoalFixture();
    const input = { goalId: goal.id, timeZone: PATH_ZONE };

    await db
      .update(tables.planItems)
      .set({ lessonId: null })
      .where(eq(tables.planItems.id, pick(items, 0).id));

    vi.stubGlobal("zoonkOutlineRunReader", async () => false);
    const asks = await Promise.all([prepareGoalNext(input), prepareGoalNext(input)]);

    expect(asks).toMatchObject([
      { lessonsAskedAt: PATH_NOW.getTime(), status: "needed" },
      { lessonsAskedAt: PATH_NOW.getTime(), status: "needed" },
    ]);

    vi.setSystemTime(new Date(PATH_NOW.getTime() + MS_PER_MINUTE));

    await expect(prepareGoalNext(input)).resolves.toMatchObject({
      lessonsAskedAt: PATH_NOW.getTime(),
    });

    const later = new Date(PATH_NOW.getTime() + 15 * 60_000);

    vi.setSystemTime(later);

    vi.stubGlobal("zoonkOutlineRunReader", async () => true);

    await expect(prepareGoalNext(input)).resolves.toMatchObject({
      next: { status: "preparing", writing: true },
      status: "ready",
    });

    vi.stubGlobal("zoonkOutlineRunReader", async () => false);

    await expect(prepareGoalNext(input)).resolves.toMatchObject({
      lessonsAskedAt: later.getTime(),
    });
  });
});
