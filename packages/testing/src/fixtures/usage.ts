import { randomUUID } from "node:crypto";
import { type UsageRecord, prisma } from "@zoonk/db";

export async function usageRecordsFixture({
  count,
  ...attrs
}: Partial<Omit<UsageRecord, "targetId">> & Pick<UsageRecord, "userId"> & { count: number }) {
  await prisma.orm.public.UsageRecord.createAndCount(
    Array.from({ length: count }, () => ({
      countedAt:
        !attrs.kind || attrs.kind === "lessonStart" ? (attrs.createdAt ?? new Date()) : null,
      kind: "lessonStart" as const,
      ...attrs,
      targetId: randomUUID(),
    })),
  );
}

const FIRST_TEST_ONLY_YEAR = 2100;
const FIRST_TEST_ONLY_DAY = new Date(Date.UTC(FIRST_TEST_ONLY_YEAR, 0, 1));

export async function resetGuestSpend() {
  await prisma.orm.public.GuestSpendDay.where((row) =>
    row.day.lt(FIRST_TEST_ONLY_DAY),
  ).deleteAndCount();

  await prisma.orm.public.BrandGuestSharedDay.where((row) =>
    row.day.lt(FIRST_TEST_ONLY_DAY),
  ).deleteAndCount();
}

/**
 * E2E servers never resume a past server's runs, so a call one left open never ends: its learner's
 * next call waits on it, and its clock keeps counting toward their monthly budget.
 */
export async function clearLeftOpenLiveCalls() {
  await prisma.orm.public.LiveCallConnection.where((row) =>
    row.state.neq("ended"),
  ).deleteAndCount();
}
