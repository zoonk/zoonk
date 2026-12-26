import { randomUUID } from "node:crypto";
import { db } from "@zoonk/db";
import { inTurn } from "../../../_utils/in-turn";
import { settleHold } from "../../../brands/billing/charges";
import { holdForCompany } from "../../money/hold-for-company";
import { spendOn } from "../spend-on";

/** What a run that writes a lesson for a company does with its money. */
export const makeLessons = (organizationId: string) => ({
  /** Each of its calls costs something, and none of it is asked for yet. */
  beginLesson: async (calls: readonly number[]) => {
    const held = await db.transaction((tx) =>
      holdForCompany(tx, { id: randomUUID(), organizationId, what: "newLesson" }),
    );

    if (held.status !== "held") {
      return { holdId: null, status: held.status };
    }

    const { holdId, status } = held;
    await inTurn(calls, (micros) => spendOn(holdId, micros));
    return { holdId, status };
  },
  /** Its run says so once, or twice when the step that does died after it. */
  endLesson: async (
    holdId: string,
    { isMade, isTwice }: { isMade: boolean; isTwice: boolean },
  ): Promise<void> => {
    await inTurn(isTwice ? [1, 2] : [1], () => settleHold(holdId, { isMade }));
  },
});
