import "server-only";
import { STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { type TransactionClient, prisma } from "@zoonk/db";
import { logInfo } from "@zoonk/utils/logger";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { getWarmUpRepair } from "../library/warm-ups/warm-up-repair";
import { getStaffActor } from "./get-staff-actor";

async function requestDeck({
  apply,
  db,
  goalId,
}: {
  apply: boolean;
  db: TransactionClient;
  goalId: string;
}) {
  if (apply) {
    await db.$queryRaw`SELECT id FROM goals WHERE id = ${goalId}::uuid FOR UPDATE`;
  }

  const repair = await getWarmUpRepair(goalId, db);

  if (repair.status !== "needed") {
    return repair.status;
  }

  const { userId } = repair;

  const owed = await db.followUp.findFirst({
    where: { failedAt: null, key: goalId, kind: "prepareGoalWarmUp", userId },
  });

  if (owed) {
    return "owed";
  }

  if (!apply) {
    return "preview";
  }

  await oweFollowUps({
    db,
    followUps: [{ input: { goalId, repair: true }, kind: "prepareGoalWarmUp" }],
    userId,
  });

  return "applied";
}

export async function repairWarmUp({ apply, goalId }: { apply: boolean; goalId: string }) {
  const actor = await getStaffActor(apply ? STAFF_REPAIR_SCOPE : undefined);

  const status =
    actor.status === "ready"
      ? await prisma.$transaction((db) => requestDeck({ apply, db, goalId }))
      : actor.status;

  logInfo(
    JSON.stringify({
      actorUserId: "userId" in actor ? actor.userId : null,
      apply,
      clientId: "clientId" in actor ? actor.clientId : null,
      event: "staff.warm-up-repair",
      goalId,
      status,
    }),
  );

  return { status };
}
