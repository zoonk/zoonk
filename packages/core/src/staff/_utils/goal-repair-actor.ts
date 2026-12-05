import "server-only";
import { STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { logInfo } from "@zoonk/utils/logger";
import { getStaffActor } from "../get-staff-actor";

/** A goal repair previews with a staff read login, applies only with the repair scope, and logs both. */
export async function getGoalRepairActor({
  apply,
  event,
  goalId,
}: {
  apply: boolean;
  event: string;
  goalId: string;
}) {
  const actor = await getStaffActor(apply ? STAFF_REPAIR_SCOPE : undefined);
  const identified = "userId" in actor ? actor : null;

  const audit = (fields: object) =>
    logInfo(
      JSON.stringify({
        actorUserId: identified?.userId ?? null,
        clientId: identified?.clientId ?? null,
        event,
        goalId,
        ...fields,
      }),
    );

  return { actor, audit };
}
