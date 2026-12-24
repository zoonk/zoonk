import "server-only";
import { openChannels } from "../messages/channels/open-channels";
import { type ReachableContact, listWaysToReach } from "../messages/plan-delivery";

/**
 * Whether a letter may go home in a child's bag. Not when nothing else could tell whose hands it's in: we can't
 * send this adult a code, and another adult of the same child may not see them.
 */
export function mayGoHome({
  children,
  contacts,
}: {
  children: readonly { child: { adults: readonly { maySee: boolean }[] } }[];
  contacts: readonly ReachableContact[];
}): boolean {
  const canBeAsked =
    listWaysToReach({ channels: new Set(openChannels().keys()), contacts }).length > 0;

  return canBeAsked || children.every(({ child }) => child.adults.every(({ maySee }) => maySee));
}
