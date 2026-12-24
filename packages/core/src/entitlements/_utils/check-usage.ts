import "server-only";
import { type UsageKind, prisma } from "@zoonk/db";
import { getEstimatedCostMicros } from "../limits";
import { type EntitlementViewer, forSubject } from "./entitlement-viewer";
import { evaluateUsage } from "./evaluate-usage";
import { type ClaimSubject, findWorkSponsor } from "./find-sponsor";
import { fitsGuestSpend, readGuestSpentMicros } from "./guest-spend-budget";
import { countUsage } from "./usage-counts";

export async function canStartUsage({
  kind,
  now,
  subject,
  viewer: asked,
}: {
  kind: UsageKind;
  now: Date;
  subject?: ClaimSubject;
  viewer: EntitlementViewer;
}): Promise<boolean> {
  const viewer = await forSubject(prisma, asked, subject);
  const { organizationId, payerId, userId } = viewer;

  const sponsor = viewer.isGuest
    ? null
    : await findWorkSponsor({ now, organizationId, subject, userId });

  if (sponsor?.started) {
    return true;
  }

  const generated = false;
  const costMicros = getEstimatedCostMicros({ generated, kind });
  const checksGuestSpend = viewer.isGuest && costMicros > 0;

  const [counts, spentMicros] = await Promise.all([
    countUsage({ client: prisma, kind, now, sponsorId: payerId, userId }),
    checksGuestSpend ? readGuestSpentMicros(now, organizationId) : 0,
  ]);

  return (
    evaluateUsage({ costMicros, counts, generated, kind, now, tier: viewer.tier }).status ===
      "allowed" &&
    (!checksGuestSpend || fitsGuestSpend({ costMicros, spentMicros }))
  );
}
