import { MS_PER_DAY, MS_PER_SECOND } from "@zoonk/utils/date";
import { z } from "zod";
import { toPlanInvoice } from "./fake-stripe-invoices";
import { change, get, type makeInsert, type makeRows, page } from "./fake-stripe-rows";

const itemsSchema = z.object({ data: z.tuple([z.object({ current_period_start: z.number() })]) });

const DAYS_KEPT = 30;
const SECONDS_KEPT = (DAYS_KEPT * MS_PER_DAY) / MS_PER_SECOND;

const toSeconds = () => Math.floor(Date.now() / MS_PER_SECOND);

/** What Stripe did on a test clock when somebody paused a plan in its dashboard and resumed it. */
export function makePauses({
  insert,
  monthAfter,
  periodEnds,
  rows: { events, invoices, subscriptions },
}: {
  insert: ReturnType<typeof makeInsert>["insert"];
  monthAfter: (start: number, months: number) => number;
  periodEnds: Map<string, number>;
  rows: ReturnType<typeof makeRows>;
}) {
  const getStart = (id: string) =>
    itemsSchema.parse(get(subscriptions, id).items).data[0].current_period_start;

  const setMonth = (id: string, { from, to }: { from: number; to: number }) =>
    change(subscriptions, id, {
      items: { data: [{ current_period_end: to, current_period_start: from }] },
    });

  /** Stripe keeps what happened for 30 days, and nothing else says when a plan was paused. */
  const tell = (id: string, type: "paused" | "resumed") =>
    insert(events, {
      created: toSeconds(),
      data: { object: { ...get(subscriptions, id), object: "subscription" } },
      type: `customer.subscription.${type}`,
    });

  return {
    events: {
      /** For as long as Stripe keeps them, the newest first. */
      list: ({ types }: { types: string[] }) =>
        page(
          events
            .filter(
              ({ created, type }) =>
                Number(created) >= toSeconds() - SECONDS_KEPT && types.includes(String(type)),
            )
            .toReversed(),
        ),
    },
    /** Its month is cut short, and no other begins until it's resumed. */
    pause(id: string) {
      setMonth(id, { from: getStart(id), to: toSeconds() });
      change(subscriptions, id, { status: "paused" });
      tell(id, "paused");
    },
    /** Another month begins at once, unless it's asked to go on with the one it was in. */
    resume(id: string, anchor: "now" | "unchanged") {
      const now = toSeconds();

      if (anchor === "now") {
        const month = { from: now, to: monthAfter(now, 1) };
        periodEnds.set(id, month.to);

        const { id: invoice } = insert(invoices, {
          ...toPlanInvoice(month, id),
          billing_reason: "subscription_cycle",
          customer: get(subscriptions, id).customer,
          status: "paid",
        });

        change(subscriptions, id, { billing_cycle_anchor: now, latest_invoice: invoice });
      }

      setMonth(id, { from: anchor === "now" ? now : getStart(id), to: periodEnds.get(id) ?? 0 });
      change(subscriptions, id, { status: "active" });
      tell(id, "resumed");
    },
  };
}
