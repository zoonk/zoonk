import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { SET_NOW, SET_ZONE, findOpenSet, pick, setGoalFixture } from "./_test-utils/set-goal";
import { ensureOpenSetFor } from "./ensure-open-set-for";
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

  it("gives every request the ask that's being worked on, and a new one once nobody is", async () => {
    freezeClock();
    vi.setSystemTime(SET_NOW);
    const { goal, items } = await setGoalFixture();
    const input = { goalId: goal.id, timeZone: SET_ZONE };

    await prisma.planItem.update({ data: { lessonId: null }, where: { id: pick(items, 0).id } });

    vi.stubGlobal("zoonkOutlineRunReader", async () => false);
    const asks = await Promise.all([prepareGoalNext(input), prepareGoalNext(input)]);

    expect(asks).toMatchObject([
      { lessonsAskedAt: SET_NOW.getTime(), status: "needed" },
      { lessonsAskedAt: SET_NOW.getTime(), status: "needed" },
    ]);

    vi.setSystemTime(new Date(SET_NOW.getTime() + MS_PER_MINUTE));

    await expect(prepareGoalNext(input)).resolves.toMatchObject({
      lessonsAskedAt: SET_NOW.getTime(),
    });

    const later = new Date(SET_NOW.getTime() + 15 * 60_000);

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

describe(ensureOpenSetFor, () => {
  it("opens the goal's next set once for the learner the work was authorized as", async () => {
    freezeClock();
    vi.setSystemTime(SET_NOW);
    const { goal, lessons } = await setGoalFixture({ signIn: false });
    const owner = { goalId: goal.id, userId: goal.userId };
    const opened = await ensureOpenSetFor(owner);
    const open = await findOpenSet(goal.id);

    expect(opened).toStrictEqual({ setId: open?.id, status: "open" });

    expect(open?.stops.map((stop) => stop.key)).toStrictEqual(
      lessons.slice(0, 3).map((lesson) => `lesson:${lesson.id}`),
    );

    await expect(ensureOpenSetFor(owner)).resolves.toStrictEqual(opened);
    await expect(prisma.goalSet.count({ where: { goalId: goal.id } })).resolves.toBe(1);

    const other = await userFixture();

    await expect(ensureOpenSetFor({ goalId: goal.id, userId: other.id })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("opens nothing while the goal's next lessons aren't outlined", async () => {
    const { goal, items } = await setGoalFixture({ signIn: false });

    await prisma.planItem.update({ data: { lessonId: null }, where: { id: pick(items, 0).id } });

    await expect(ensureOpenSetFor({ goalId: goal.id, userId: goal.userId })).resolves.toStrictEqual(
      { status: "preparing" },
    );

    await expect(prisma.goalSet.count({ where: { goalId: goal.id } })).resolves.toBe(0);
  });
});
