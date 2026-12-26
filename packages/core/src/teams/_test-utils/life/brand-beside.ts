import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { expect } from "vitest";
import { listCharges, payingCompany } from "../../../_test-utils/company-learner";
import { inTurn } from "../../../_utils/in-turn";
import { SUBSCRIPTION_CENTS } from "../../../brands/billing/_utils/company-plan";
import { settleHold } from "../../../brands/billing/charges";
import { placeHolds } from "../../../brands/billing/holds";
import { MICROS_PER_CENT } from "../plan-steps";
import { spendOn } from "../spend-on";
import { type Kind } from "./work-world";

/** Its limit has this much room for AI, in cents, once its plan is paid. */
const ROOM_CENTS = 400;
const LONGER_THAN_A_LIFE = 3000;
const WORK = { lesson: 800_000, map: 500_000, outline: 240_000 } as const;

const isTheirs = (kind: Kind): kind is keyof typeof WORK => Object.hasOwn(WORK, kind);

/**
 * A company with a public page, which asks for the same lessons, maps and plans at the same moments. It pays for each
 * call as it comes, whether or not anything gets made, and never past the limit it set.
 */
export async function makeBrand() {
  const { organizationId, subscription } = await payingCompany({
    limit: (SUBSCRIPTION_CENTS + ROOM_CENTS) / 100,
  });

  await db
    .update(tables.subscriptions)
    .set({ periodEnd: addDays(new Date(), LONGER_THAN_A_LIFE) })
    .where(eq(tables.subscriptions.id, subscription.id));

  const holds = new Map<string, string>();
  let paid = 0;

  const spend = async (name: string, cents: number): Promise<void> => {
    const holdId = holds.get(name);

    if (holdId) {
      await spendOn(holdId, cents * MICROS_PER_CENT);
      paid = Math.min(ROOM_CENTS, paid + cents);
    }
  };

  return {
    begin: async (name: string, { cents, kind }: { cents: readonly number[]; kind: Kind }) => {
      if (!isTheirs(kind)) {
        return;
      }

      const asks = [{ id: randomUUID(), micros: WORK[kind], work: kind }];

      const placed = await db.transaction((tx) =>
        placeHolds(tx, { asks, now: new Date(), organizationId }),
      );

      if (placed.status === "held") {
        holds.set(name, foundRow(placed.ids[0]));
        await inTurn(cents, (some) => spend(name, some));
      } else {
        expect({ paid, status: placed.status }).toStrictEqual({ paid, status: "full" });
      }
    },
    check: async (): Promise<void> => {
      const charges = await listCharges(organizationId);
      const micros = charges.reduce((sum, { amountMicros }) => sum + Number(amountMicros), 0);

      expect({ beside: micros / MICROS_PER_CENT }).toStrictEqual({ beside: paid });
    },
    end: async (name: string, isMade: boolean): Promise<void> => {
      const holdId = holds.get(name);

      if (holdId) {
        await settleHold(holdId, { isMade });
      }
    },
    spend,
  };
}

export type Brand = Awaited<ReturnType<typeof makeBrand>>;
