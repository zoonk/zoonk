import "server-only";
import { countOnceToday } from "../_utils/daily-count";
import { withTeamLocked } from "../team/lock-team";

/** Far past any day's choosing, for a person and their AI together. */
const A_DAY = { font: 40, reading: 20 } as const;

/** Counts a typeface to keep or a website to read, before the work. False once the day has no more. */
export function claimLookWork(organizationId: string, work: keyof typeof A_DAY): Promise<boolean> {
  return withTeamLocked(organizationId, (tx) =>
    countOnceToday(tx, { key: `brand-look:${work}:${organizationId}`, limit: A_DAY[work] }),
  );
}
