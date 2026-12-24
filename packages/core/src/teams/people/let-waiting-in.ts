import "server-only";
import { prisma } from "@zoonk/db";
import { hasLivePlan } from "../has-live-plan";
import { openWaitingStays } from "./stays";

async function openAll(organizationId: string): Promise<number> {
  const opened = await prisma.$transaction((tx) =>
    openWaitingStays(tx, { now: new Date(), organizationId }),
  );

  return opened === 0 ? 0 : opened + (await openAll(organizationId));
}

/**
 * Everybody who waited for a plan or for a first day that came is let in, some at a time so no write is long.
 * Without a plan they go on waiting. It answers how many came in.
 */
export async function letWaitingIn(organizationId: string): Promise<number> {
  return (await hasLivePlan(organizationId)) ? openAll(organizationId) : 0;
}
