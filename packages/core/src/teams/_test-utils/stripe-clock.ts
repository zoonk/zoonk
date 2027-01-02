import { foundRow } from "@zoonk/db";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { type createFakeStripe } from "../../_test-utils/fake-stripe";
import { STRIPE_DOWN } from "../../_test-utils/fake-stripe-failures";
import { inTurn } from "../../_utils/in-turn";
import { syncCompanySubscription } from "../../brands/billing/handle-company-event";

type Fake = ReturnType<typeof createFakeStripe>;

/** What Stripe does by itself as time passes, and its news of it. */
export function makeStripeClock({
  card,
  fake,
}: {
  /** Which of them is refused from its next month on. */
  card: { declined: string | null };
  fake: Fake;
}) {
  const turned = new Set<string>();

  /** True when it did something to that card. */
  function turn(id: string): boolean {
    const isTurned = fake.turnClock(id);
    const isEnded = fake.rows.subscriptions.find((one) => one.id === id)?.ended_at;

    if (isTurned && card.declined === id && !isEnded) {
      fake.set("subscriptions", id, { status: "past_due" });
    }

    return isTurned;
  }

  /** What it says of one is saved, and the next time we ask about it nobody answers. */
  async function cutShort(id: string): Promise<void> {
    const { retrieve } = fake.client.subscriptions;
    let asked = 0;

    fake.client.subscriptions.retrieve = async (...given) => {
      asked += 1;

      if (asked > 1) {
        throw new Error(STRIPE_DOWN);
      }

      return retrieve(...given);
    };

    try {
      await syncCompanySubscription(id);
    } finally {
      fake.client.subscriptions.retrieve = retrieve;
    }
  }

  const listCards = () => fake.rows.subscriptions.map(({ id }) => id);

  return {
    /** Of all it did since the last time. It answers whether there was any. `isCut`: it stops answering after that. */
    tellNews: async ({ isCut = false } = {}): Promise<boolean> => {
      const ids = [...turned];
      turned.clear();

      await inTurn(ids, (id) =>
        isCut && ids.length === 1 ? cutShort(id) : syncCompanySubscription(id),
      );

      return ids.length > 0;
    },
    /** Each month closes the one before, and we hear of each. */
    turnClock: async (): Promise<void> => {
      for (const id of listCards()) {
        while (turn(id)) {
          // oxlint-disable-next-line no-await-in-loop -- One after the other.
          await syncCompanySubscription(id);
        }
      }
    },
    /** Whoever hears of it. Which cards it did something to waits for its news. */
    turnSilently: (): void => {
      for (const id of listCards()) {
        while (turn(id)) {
          turned.add(id);
        }
      }
    },
  };
}

/** A first payment the bank never confirms, until somebody cancels it. */
export async function neverClear({ fake, id }: { fake: Fake; id: string }): Promise<void> {
  const { latest_invoice: invoice } = foundRow(
    fake.rows.subscriptions.find((one) => one.id === id),
  );

  fake.set("invoices", String(invoice), { status: "open", status_transitions: { paid_at: null } });
  fake.set("subscriptions", id, { status: "incomplete" });
  await syncCompanySubscription(id);

  fake.set("subscriptions", id, {
    ended_at: Math.floor(Date.now() / MS_PER_SECOND),
    // As Stripe calls it when somebody cancels it, which looks like one that worked.
    status: "canceled",
  });

  await syncCompanySubscription(id);
}
