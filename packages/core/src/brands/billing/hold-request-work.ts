import "server-only";
import { prisma } from "@zoonk/db";
import { findWorkSponsor } from "../../entitlements/_utils/find-sponsor";
import { readAiPrice } from "./_utils/ai-price";
import { placeHolds } from "./holds";

/** Reading a request, matching its problem and writing its answer's outline. */
const REQUEST_MICROS = 60_000;

/**
 * For the runs that work on what a person asked a company, before they have a goal or for one they
 * already started. The company comes from the saved request. Null leaves the work to Zoonk.
 */
export async function holdRequestWork(requestId: string): Promise<string | null> {
  const price = readAiPrice();

  const request =
    price === null
      ? null
      : await prisma.onboardingDraft.findUnique({
          select: { organizationId: true, user: { select: { isAnonymous: true } }, userId: true },
          where: { id: requestId },
        });

  if (price === null || !request?.organizationId || request.user.isAnonymous) {
    return null;
  }

  const { organizationId, userId } = request;
  const now = new Date();
  const sponsor = await findWorkSponsor({ now, organizationId, userId });

  const held =
    sponsor &&
    (await prisma.$transaction((tx) =>
      placeHolds(tx, {
        asks: [
          { id: `request:${requestId}`, micros: Math.ceil(REQUEST_MICROS * price), work: "system" },
        ],
        now,
        organizationId,
        userId,
      }),
    ));

  return held?.status === "held" ? (held.ids[0] ?? null) : null;
}
