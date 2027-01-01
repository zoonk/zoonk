import "server-only";
import { askApi } from "../../follow-ups/ask-api";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { claimLookWork } from "./claim-look-work";
import { type LookReading, lookReadingSchema } from "./look-reading";

/** Its own page load, then up to six typefaces. */
const TIMEOUT_MS = 60_000;

/**
 * What the company's website looks like now, for an admin's form to show. Their page stays as it is
 * until they publish. Throws when the API doesn't answer.
 */
export async function readLookAgain({ organizationId }: { organizationId?: string } = {}): Promise<
  BrandRefusal | LookReading | { status: "limited" }
> {
  const actor = await getBrandActor({ organizationId, role: "admin" });

  if (actor.status !== "ready") {
    return actor;
  }

  if (!(await claimLookWork(actor.organizationId, "reading"))) {
    return { status: "limited" };
  }

  return lookReadingSchema.parse(
    await askApi({
      input: { organizationId: actor.organizationId },
      path: "company-look",
      timeoutMs: TIMEOUT_MS,
    }),
  );
}
