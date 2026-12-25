import { MS_PER_SECOND } from "@zoonk/utils/date";
import { z } from "zod";
import { change, get, type makeRows } from "./fake-stripe-rows";

const itemsSchema = z.object({ data: z.tuple([z.object({ current_period_start: z.number() })]) });

const toSeconds = () => Math.floor(Date.now() / MS_PER_SECOND);

/** What Stripe did on a test clock when somebody paused a plan in its dashboard and resumed it. */
export function makePauses({
  monthAfter,
  periodEnds,
  rows: { subscriptions },
}: {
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

  return {
    /** Its month is cut short, and no other begins until it's resumed. */
    pause(id: string) {
      setMonth(id, { from: getStart(id), to: toSeconds() });
      change(subscriptions, id, { status: "paused" });
    },
    /** Another month begins at once, unless it's asked to go on with the one it was in. */
    resume(id: string, anchor: "now" | "unchanged") {
      const now = toSeconds();

      if (anchor === "now") {
        periodEnds.set(id, monthAfter(now, 1));
        change(subscriptions, id, { billing_cycle_anchor: now });
      }

      setMonth(id, { from: anchor === "now" ? now : getStart(id), to: periodEnds.get(id) ?? 0 });
      change(subscriptions, id, { status: "active" });
    },
  };
}
