import "server-only";
import { getStaffSessionUser } from "../staff/_utils/staff-session";
import { logContentFix } from "./_utils/content-fix-view";
import { type Refused, decideAs } from "./_utils/decision";
import { STAFF_SCOPE } from "./_utils/fix-scope";
import { type Retried, retryFailedMedia } from "./_utils/retry-failed-media";

/**
 * Makes a waiting fix's failed media again, such as a clip no voice could read before the voices
 * changed. It needs a staff session but no passkey, since it changes no content.
 */
export async function retryContentFixMedia(fixId: string): Promise<Refused | Retried> {
  const started = performance.now();
  const staff = await getStaffSessionUser();

  const result = await decideAs({
    decider: staff,
    id: fixId,
    run: (userId) => retryFailedMedia({ fixId, scope: STAFF_SCOPE, userId }),
  });

  logContentFix({
    action: "retryMedia",
    actorUserId: staff.status === "ready" ? staff.userId : null,
    fixId,
    outcome: result.status === "retried" && result.retried === 0 ? "unchanged" : result.status,
    started,
  });

  return result;
}
