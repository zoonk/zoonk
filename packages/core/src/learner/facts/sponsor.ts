import "server-only";
import { cacheTag } from "next/cache";
import { siteTag } from "../../brands/sites/get-site";
import { getAllowanceCacheTag } from "../../cache/tags";
import {
  type ClaimSubject,
  type Sponsor,
  findOpenSponsor,
} from "../../entitlements/_utils/find-sponsor";
import { getRequestInstant } from "./request-instant";

/** GET-only: the company that would pay for what the learner starts next; a claim asks again. */
export async function readSponsor({
  organizationId,
  subject,
  userId,
}: {
  organizationId?: string | null;
  subject?: ClaimSubject;
  userId: string;
}): Promise<Sponsor | null> {
  "use cache: private";

  cacheTag(getAllowanceCacheTag(userId));

  const sponsor = await findOpenSponsor({
    now: await getRequestInstant(),
    organizationId,
    subject,
    userId,
  });

  if (organizationId ?? sponsor) {
    cacheTag(siteTag(organizationId ?? sponsor?.organizationId ?? ""));
  }

  return sponsor;
}
