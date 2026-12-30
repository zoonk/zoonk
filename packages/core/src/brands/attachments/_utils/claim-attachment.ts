import "server-only";
import { countOnceToday } from "../../_utils/daily-count";
import { findBrandSubscription } from "../../sites/subscription";
import { withTeamLocked } from "../../team/lock-team";

/** Files a day, far past any day's lessons, and past the one lesson a company makes before a plan. */
const FILES_A_DAY = { free: 60, plan: 1000 } as const;

export function claimAttachmentFile(organizationId: string): Promise<boolean> {
  return withTeamLocked(organizationId, async (tx) => {
    const hasPlan = await findBrandSubscription({ db: tx, organizationId });

    return countOnceToday(tx, {
      key: `brand-attachments:${organizationId}`,
      limit: hasPlan ? FILES_A_DAY.plan : FILES_A_DAY.free,
    });
  });
}
