import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { after } from "next/server";
import { inTurn } from "../_utils/in-turn";

/**
 * What happens to a company waits until its owner's account is gone, so a deletion that fails changes nothing, and one
 * that works never waits for a company. One that fails is left to our hourly job, and never holds back the others.
 */
export function settleOnceGone(
  organizationIds: ReadonlySet<string>,
  settle: (organizationId: string) => Promise<void>,
): void {
  if (organizationIds.size === 0) {
    return;
  }

  after(() =>
    inTurn(organizationIds, async (organizationId) => {
      const { error } = await safeAsync(() => settle(organizationId));

      if (error) {
        reportFailure("A company whose owner deleted their account wasn't settled yet", {
          error,
          key: organizationId,
        });
      }
    }),
  );
}
