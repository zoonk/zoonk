import { type Contact } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { type DeliveryTry } from "./delivery-tries";

/** How long an urgent message waits to be opened before it goes another way. */
const UNOPENED_MS = 30 * MS_PER_MINUTE;
/** Longer than any provider takes to answer. After it, a try nobody finished is one we know nothing about. */
export const SENDING_MS = MS_PER_MINUTE;

/** A provider that takes nothing is asked again after a minute, then two, and so on. */
const MOST_BUSY = 5;

/** The channels we send by, the one that's noticed first at the top. A number to call is for a person. */
const ORDER = ["whatsapp", "text", "email"] as const;
export type SendingChannel = (typeof ORDER)[number];

export type ReachableContact = Pick<
  Contact,
  "address" | "agreedAt" | "channel" | "id" | "returnedAt" | "stoppedAt"
>;

function isSendingChannel(channel: string): channel is SendingChannel {
  return ORDER.some((one) => one === channel);
}

/** What still reaches this person: not stopped, not gone, with the yes its channel asks for. */
export function listWaysToReach<Reached extends ReachableContact>({
  channels,
  contacts,
}: {
  /** The channels that work here today. */
  channels: ReadonlySet<SendingChannel>;
  contacts: readonly Reached[];
}): (Reached & { channel: SendingChannel })[] {
  const reachable = contacts.filter(
    (contact): contact is Reached & { channel: SendingChannel } =>
      isSendingChannel(contact.channel) &&
      channels.has(contact.channel) &&
      !contact.stoppedAt &&
      !contact.returnedAt &&
      // WhatsApp takes a business's message only to someone who said yes to it.
      (contact.channel !== "whatsapp" || contact.agreedAt !== null),
  );

  return reachable.toSorted((a, b) => ORDER.indexOf(a.channel) - ORDER.indexOf(b.channel));
}

export type DeliveryPlan<Reached> =
  | { contact: Reached; what: "send" }
  /** Whoever sent it, or the office, sees that nothing got through. */
  | { what: "unreached" }
  /** The provider never answered the last try. */
  | { what: "lookUp"; tried: DeliveryTry }
  | { until: Date; what: "wait" }
  | { what: "done" };

/**
 * What to do now for one person's copy. One message is one try at a time: another way is tried only once the
 * last one failed, was never heard of again, or went unopened though it can't wait.
 */
export function planDelivery<Reached extends { id: string }>({
  isOpened,
  isUrgent,
  now,
  tries,
  ways,
}: {
  isOpened: boolean;
  isUrgent: boolean;
  now: Date;
  tries: readonly DeliveryTry[];
  ways: readonly Reached[];
}): DeliveryPlan<Reached> {
  const last = tries.at(-1);
  const busy = tries.filter(({ result }) => result === "busy").length;

  const tried = new Set(
    tries
      .filter(({ result }) => result !== "busy" || busy >= MOST_BUSY)
      .map(({ contactId }) => contactId),
  );

  const next = ways.find(({ id }) => !tried.has(id));

  if (last?.result === null) {
    const until = new Date(last.at.getTime() + SENDING_MS);
    return until > now ? { until, what: "wait" } : { tried: last, what: "lookUp" };
  }

  if (last?.result === "busy") {
    const until = new Date(last.at.getTime() + busy * MS_PER_MINUTE);

    if (until > now) {
      return { until, what: "wait" };
    }
  }

  if (last?.result === "sent") {
    if (!isUrgent || isOpened) {
      return { what: "done" };
    }

    const until = new Date(last.at.getTime() + UNOPENED_MS);

    if (until > now) {
      return { until, what: "wait" };
    }
  }

  return next ? { contact: next, what: "send" } : { what: "unreached" };
}
