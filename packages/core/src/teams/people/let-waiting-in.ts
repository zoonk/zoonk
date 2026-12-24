import "server-only";
import { prisma } from "@zoonk/db";
import { hasLivePlan } from "../has-live-plan";
import { openWaitingStays } from "./stays";

/** Once a plan starts, everybody who waited for it comes in, some at a time so no write is long. */
export async function letWaitingIn(organizationId: string): Promise<void> {
  if (!(await hasLivePlan(organizationId))) {
    return;
  }

  const opened = await prisma.$transaction((tx) =>
    openWaitingStays(tx, { now: new Date(), organizationId }),
  );

  if (opened > 0) {
    await letWaitingIn(organizationId);
  }
}
