import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { askByLink } from "../access/run-by-link";
import { askSchoolNow } from "../access/run-school-capability";
import { readDeliveryLink } from "../sessions/delivery-link";
import { type SeenMessage, seeMessage } from "./see-message";

/** A message somebody opened: by the link they got it with, which says which one it is, or from their own page. */
export async function readTheirMessage({
  deliveryId,
  link,
}: {
  deliveryId: unknown;
  link?: unknown;
}): Promise<SeenMessage | null> {
  const byLink = typeof link === "string" && link ? link : null;
  const asked = byLink ? readDeliveryLink(byLink, new Date())?.deliveryId : deliveryId;

  if (!isUuid(asked)) {
    return null;
  }

  const answer = byLink
    ? await askByLink(byLink, seeMessage, { deliveryId: asked })
    : await askSchoolNow(seeMessage, { deliveryId: asked });

  return answer.status === "ready" ? answer.data : null;
}
