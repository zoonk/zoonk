import { type User, prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { after } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { payingCompany, setAiPrice } from "../../_test-utils/company-learner";
import { MICROS_PER_DOLLAR, SUBSCRIPTION_MICROS } from "../billing/_utils/bill-amounts";
import { academyCompany, academyCourseFixture } from "./_test-utils/academy-course";
import { mockVisitor } from "./_test-utils/company-requests";
import { startAcademyCourse } from "./start-academy-course";

/** What guests may spend in a day on the page of a company that claimed it. */
const GUEST_DAY_MICROS = 25_000_000;
const FREE_GOALS = 3;

type Place = { brandSlug: string; courseId: string; organizationId: string };

async function payingPlace(limitMicros?: number): Promise<Place> {
  const { organization, organizationId, product } = await payingCompany({
    limit: limitMicros && limitMicros / MICROS_PER_DOLLAR,
  });

  const course = await academyCourseFixture({ organizationId, productId: product.id });
  return { brandSlug: organization.slug, courseId: course.id, organizationId };
}

async function freePlace(): Promise<Place> {
  const { brandSlug, course, organizationId } = await academyCompany();
  return { brandSlug, courseId: course.id, organizationId };
}

/** Someone who accepted what the company sees, studying `goals` of their own on zoonk.com already. */
async function learner({ goals = 0, organizationId }: { goals?: number; organizationId: string }) {
  const user = await userFixture();

  await Promise.all([
    prisma.brandPerson.create({
      data: { consentedAt: new Date(), organizationId, userId: user.id },
    }),
    ...Array.from({ length: goals }, () => goalFixture({ userId: user.id })),
  ]);

  return user;
}

async function guest(): Promise<User> {
  const user = await userFixture();
  return prisma.user.update({ data: { isAnonymous: true }, where: { id: user.id } });
}

function start({ brandSlug, courseId, organizationId }: Place, user: User) {
  // Read as the start begins, before it waits for anything.
  mockVisitor({ organizationId, user });
  return startAcademyCourse({ brandSlug, courseId, language: "en" });
}

function spendGuestDay(organizationId: string, spentMicros: number) {
  const day = new Date(new Date().toISOString().slice(0, "2026-12-24".length));
  return prisma.brandGuestSpendDay.create({ data: { day, organizationId, spentMicros } });
}

/** Everything a start writes, for the people who pressed and the company they pressed at. */
async function readTraces({ organizationId }: Place, users: readonly User[]) {
  const mine = { userId: { in: users.map((user) => user.id) } };

  const [goals, plans, items, followUps, missions, usage, people, holds, periods, days] =
    await Promise.all([
      prisma.goal.findMany({ orderBy: { id: "asc" }, where: mine }),
      prisma.plan.count({ where: { goal: mine } }),
      prisma.planItem.count({ where: { plan: { goal: mine } } }),
      prisma.followUp.count({ where: mine }),
      prisma.onboardingMissions.count({ where: mine }),
      prisma.usageRecord.count({ where: mine }),
      prisma.brandPerson.findMany({ orderBy: { userId: "asc" }, where: mine }),
      prisma.brandHold.count({ where: { organizationId } }),
      prisma.brandPeriod.findMany({ where: { organizationId } }),
      prisma.brandGuestSpendDay.findMany({ where: { organizationId } }),
    ]);

  return {
    days: days.map((day) => day.spentMicros),
    followUps,
    goals,
    holds,
    items,
    missions,
    people,
    plans,
    reserved: periods.map((period) => period.reservedMicros),
    usage,
  };
}

/** One got the last of the room, and only their goal, plan and work exist. */
async function expectOneStarted(place: Place, users: readonly User[], refused: string) {
  const results = await Promise.all(users.map((user) => start(place, user)));
  const mine = { userId: { in: users.map((user) => user.id) } };
  const here = { ...mine, organizationId: place.organizationId };

  expect(results.map((result) => result.status).toSorted()).toStrictEqual(
    ["created", refused].toSorted(),
  );

  await expect(prisma.goal.count({ where: here })).resolves.toBe(1);
  await expect(prisma.plan.count({ where: { goal: here } })).resolves.toBe(1);
  await expect(prisma.followUp.count({ where: mine })).resolves.toBe(1);
}

describe("a start nobody can pay for", () => {
  beforeEach(() => {
    setAiPrice();
    vi.mocked(after).mockClear();
  });

  afterEach(() => vi.unstubAllEnvs());

  it.each([
    [
      "the company's limit is full and their own goals are taken",
      async () => {
        const place = await payingPlace(1);

        return {
          place,
          status: "limitReached",
          user: await learner({ ...place, goals: FREE_GOALS }),
        };
      },
    ],
    [
      "the company pays nothing and their own goals are taken",
      async () => {
        const place = await freePlace();

        return {
          place,
          status: "limitReached",
          user: await learner({ ...place, goals: FREE_GOALS }),
        };
      },
    ],
    [
      "its guests spent the day's budget",
      async () => {
        const place = await freePlace();
        await spendGuestDay(place.organizationId, GUEST_DAY_MICROS);
        return { place, status: "signUpRequired", user: await guest() };
      },
    ],
  ])("leaves nothing behind when %s", async (_, set) => {
    const { place, status, user } = await set();
    const before = await readTraces(place, [user]);

    await expect(start(place, user)).resolves.toMatchObject({ status });
    await expect(readTraces(place, [user])).resolves.toStrictEqual(before);

    expect(after).not.toHaveBeenCalled();
  });

  it("gives the last of a company's limit to one of two people who start at once", async () => {
    const measured = await payingPlace();
    await start(measured, await learner(measured));

    const { reservedMicros } = await prisma.brandPeriod.findFirstOrThrow({
      where: { organizationId: measured.organizationId },
    });

    // A company's limit counts its plan.
    const place = await payingPlace(Number(SUBSCRIPTION_MICROS + reservedMicros));

    const users = await Promise.all([1, 2].map(() => learner({ ...place, goals: FREE_GOALS })));

    await expectOneStarted(place, users, "limitReached");

    await expect(
      prisma.brandHold.count({ where: { organizationId: place.organizationId } }),
    ).resolves.toBe(1);
  });

  it("gives the last of a day's guest budget to one of two guests who start at once", async () => {
    const measured = await freePlace();
    await start(measured, await guest());

    const { spentMicros } = await prisma.brandGuestSpendDay.findFirstOrThrow({
      where: { organizationId: measured.organizationId },
    });

    const place = await freePlace();
    await spendGuestDay(place.organizationId, GUEST_DAY_MICROS - spentMicros);
    await expectOneStarted(place, [await guest(), await guest()], "signUpRequired");

    await expect(
      prisma.brandGuestSpendDay.findFirst({ where: { organizationId: place.organizationId } }),
    ).resolves.toMatchObject({ spentMicros: GUEST_DAY_MICROS });
  });

  it("gives someone's last free goal to one of two courses they start at once", async () => {
    const [one, other] = [await freePlace(), await freePlace()];
    const user = await learner({ ...one, goals: FREE_GOALS - 1 });

    await prisma.brandPerson.create({
      data: { organizationId: other.organizationId, userId: user.id },
    });

    const results = await Promise.all([start(one, user), start(other, user)]);

    expect(results.map((result) => result.status).toSorted()).toStrictEqual([
      "created",
      "limitReached",
    ]);

    await expect(prisma.goal.count({ where: { userId: user.id } })).resolves.toBe(FREE_GOALS);
    await expect(prisma.followUp.count({ where: { userId: user.id } })).resolves.toBe(1);
  });
});
