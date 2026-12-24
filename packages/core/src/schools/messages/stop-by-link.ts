import "server-only";
import { changeByLink } from "../access/run-by-link";
import { readDeliveryLink } from "../sessions/delivery-link";
import { stopMessages } from "./open-message";

/** False for a link nobody signed, or whose person may no longer hear about the child. */
export async function stopByLink(link: string): Promise<boolean> {
  const opened = readDeliveryLink(link, new Date());

  const answer =
    opened && (await changeByLink(link, stopMessages, { deliveryId: opened.deliveryId }));

  return answer?.status === "ready";
}
