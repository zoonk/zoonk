import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { SET_NOW, SET_ZONE, pick, setGoalFixture } from "./_test-utils/set-goal";
import { prepareGoalNext } from "./prepare-goal-next";

describe(prepareGoalNext, () => {
  it("asks for the next lessons once they aren't outlined, and answers with what's next otherwise", async () => {
    freezeClock();
    vi.setSystemTime(SET_NOW);
    const { goal, items, lessons, plan } = await setGoalFixture();
    const input = { goalId: goal.id, timeZone: SET_ZONE };

    await expect(prepareGoalNext(input)).resolves.toMatchObject({
      next: { nextKey: `lesson:${pick(lessons, 0).id}`, status: "set" },
      status: "ready",
    });

    await expect(prisma.plan.findUniqueOrThrow({ where: { id: plan.id } })).resolves.toMatchObject({
      lessonsAskedAt: null,
    });

    await prisma.planItem.update({ data: { lessonId: null }, where: { id: pick(items, 0).id } });

    await expect(prepareGoalNext(input)).resolves.toStrictEqual({
      guest: false,
      lessonsAskedAt: SET_NOW.getTime(),
      status: "needed",
      userId: goal.userId,
    });

    await expect(prisma.plan.findUniqueOrThrow({ where: { id: plan.id } })).resolves.toMatchObject({
      lessonsAskedAt: SET_NOW,
    });

    const other = await userFixture();

    mockSession(other.id);

    await expect(prepareGoalNext(input)).resolves.toStrictEqual({ status: "notFound" });
  });
});
