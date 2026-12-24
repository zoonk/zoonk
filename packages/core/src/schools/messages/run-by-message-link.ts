import "server-only";
import { type SchoolCapability } from "../access/define-school-capability";
import { type LinkAnswer, runByLink } from "../access/run-by-link";
import { bookMeeting, seeMeetingTimes } from "../meetings/book-meeting";
import { readDeliveryLink } from "../sessions/delivery-link";
import { answerMessage } from "./answer-message";
import { openMessage, stopMessages } from "./open-message";
import { seeMessage } from "./see-message";

/** Longer than any link of ours. */
const MAX_LINK = 120;

/**
 * All that whoever holds a message's link may do: read it, answer it and stop more. Anything else is closed until it's
 * named here.
 */
const BY_MESSAGE_LINK: readonly SchoolCapability[] = [
  answerMessage,
  bookMeeting,
  openMessage,
  seeMeetingTimes,
  seeMessage,
  stopMessages,
];

const byName = new Map(BY_MESSAGE_LINK.map((capability) => [capability.name, capability]));

export function opensByMessageLink(name: string): boolean {
  return byName.has(name);
}

/**
 * Runs one of them for the message a link is for. Which message, and which phone or address a "stop" is about, come
 * from the link alone, whatever was sent.
 */
export async function runByMessageLink({
  key,
  link,
  name,
  sent,
}: {
  key?: string;
  link: string;
  name: string;
  sent: Record<string, unknown>;
}): Promise<LinkAnswer<unknown>> {
  const capability = byName.get(name);
  const opened = link.length <= MAX_LINK ? readDeliveryLink(link, new Date()) : null;

  if (!capability || !opened) {
    return { status: "notFound" };
  }

  const { deliveryId, way } = opened;
  const isStop = name === stopMessages.name;

  const { data, error } = capability.input.safeParse({
    ...sent,
    deliveryId,
    ...(isStop && { way }),
  });

  return data
    ? runByLink({ capability, key, link, sent: data })
    : { message: error?.message ?? "", status: "invalid" };
}
