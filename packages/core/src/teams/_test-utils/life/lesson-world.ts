import { randomUUID } from "node:crypto";
import { type TransactionClient, db } from "@zoonk/db";
import { inTurn } from "../../../_utils/in-turn";
import { settleHold } from "../../../brands/billing/charges";
import { placeHolds } from "../../../brands/billing/holds";
import { holdForCompany } from "../../money/hold-for-company";
import { spendOn } from "../spend-on";

/** A lesson never costs more than twice what we said, and a chapter's map has no such price. */
export type Making = "lesson" | "map";

const MAP_MICROS = 500_000;

async function setAside(
  tx: TransactionClient,
  { kind, organizationId }: { kind: Making; organizationId: string },
): Promise<{ holdId: string | null; status: string }> {
  const id = randomUUID();

  if (kind === "lesson") {
    const held = await holdForCompany(tx, { id, organizationId, what: "newLesson" });
    return { holdId: held.status === "held" ? held.holdId : null, status: held.status };
  }

  const asks = [{ id, micros: MAP_MICROS, work: kind }];
  const placed = await placeHolds(tx, { asks, now: new Date(), organizationId });

  return {
    holdId: placed.status === "held" ? (placed.ids[0] ?? null) : null,
    status: placed.status,
  };
}

/** What a run that writes a lesson for a company does with its money. */
export const makeLessons = (organizationId: string) => ({
  /** Each of its calls costs something, and none of it is asked for yet. */
  beginMaking: async (kind: Making, calls: readonly number[]) => {
    const { holdId, status } = await db.transaction((tx) => setAside(tx, { kind, organizationId }));

    if (holdId) {
      await inTurn(calls, (micros) => spendOn(holdId, micros));
    }

    return { holdId, status };
  },
  /** Its run says so once, or twice when the step that does died after it. */
  endMaking: async (
    holdId: string,
    { isMade, isTwice }: { isMade: boolean; isTwice: boolean },
  ): Promise<void> => {
    await inTurn(isTwice ? [1, 2] : [1], () => settleHold(holdId, { isMade }));
  },
});
