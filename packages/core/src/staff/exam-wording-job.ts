import "server-only";
import { STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { admitStaffJob } from "./_utils/staff-job";
import { getStaffActor } from "./get-staff-actor";

export async function startExamWordingJob() {
  const actor = await getStaffActor(STAFF_REPAIR_SCOPE);

  if (actor.status !== "ready") {
    return { status: actor.status };
  }

  return admitStaffJob({
    key: "pending",
    kind: "examWording",
    proposerId: actor.userId,
    reserve: async () => null,
  });
}

export { endStaffJob as finishExamWordingJob } from "./_utils/staff-job";
