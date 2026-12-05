import "server-only";
import { STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { logInfo } from "@zoonk/utils/logger";
import { listAllOwedSkillTags } from "../library/skills/tag-skill-levels";
import { getStaffActor } from "./get-staff-actor";

export type SkillTagsBackfill =
  | { status: "forbidden" | "missingScope" | "unauthorized" }
  | { owed: number; status: "preview" }
  | { owed: number; skillIds: string[]; status: "apply" };

/**
 * The Library language skills plans or shared language graphs use that still owe a level or a main
 * mode, for a release pass by a staff login. A preview counts them with a read login; `apply`, with
 * the repair scope, returns them for the API to start the tagging workflow, which claims each skill
 * before its call, so a pass overlapping a sweep never pays twice for one tag.
 */
export async function prepareSkillTagsBackfill({
  apply,
}: {
  apply: boolean;
}): Promise<SkillTagsBackfill> {
  const actor = await getStaffActor(apply ? STAFF_REPAIR_SCOPE : undefined);

  const audit = (fields: object) =>
    logInfo(
      JSON.stringify({
        actorUserId: "userId" in actor ? actor.userId : null,
        clientId: "clientId" in actor ? actor.clientId : null,
        event: "staff.skill-tags-backfill",
        ...fields,
      }),
    );

  if (actor.status !== "ready") {
    audit({ status: actor.status });
    return { status: actor.status };
  }

  const skillIds = await listAllOwedSkillTags();
  const status = apply ? "apply" : "preview";

  audit({ owed: skillIds.length, status });

  return apply
    ? { owed: skillIds.length, skillIds, status }
    : { owed: skillIds.length, status: "preview" };
}
