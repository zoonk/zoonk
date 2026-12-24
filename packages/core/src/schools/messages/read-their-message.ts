import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { askByLink } from "../access/run-by-link";
import { askSchoolNow } from "../access/run-school-capability";
import { type SeenMessage, seeMessage } from "./see-message";

/** A message somebody opened: by the link they got it with, or from their own page. */
export async function readTheirMessage({
  deliveryId,
  link,
}: {
  deliveryId: unknown;
  link?: unknown;
}): Promise<SeenMessage | null> {
  if (!isUuid(deliveryId)) {
    return null;
  }

  const answer =
    typeof link === "string" && link
      ? await askByLink(link, seeMessage, { deliveryId })
      : await askSchoolNow(seeMessage, { deliveryId });

  return answer.status === "ready" ? answer.data : null;
}
