import "server-only";
import { changeByLink } from "../access/run-by-link";
import { makeDeliveryLink, readStopLink } from "../sessions/delivery-link";
import { stopMessages } from "./open-message";

/** False for a link nobody signed, or whose person may no longer hear about the child. */
export async function stopByLink(link: string): Promise<boolean> {
  const stopped = readStopLink(link);

  if (!stopped) {
    return false;
  }

  const { deliveryId, way } = stopped;
  const opens = makeDeliveryLink({ ...stopped, now: new Date() });
  const answer = await changeByLink(opens, stopMessages, { deliveryId, way });

  // One that ended went to an address that's stopped already, or isn't anybody's here anymore.
  return answer.status === "ready" || answer.status === "linkEnded";
}
