import "server-only";
import { checkBrandAddress } from "@zoonk/ai/tasks/brands/check-brand-address";
import { prisma } from "@zoonk/db";
import { countOnceToday } from "../_utils/daily-count";
import { withTeamLocked } from "../team/lock-team";
import { type AddressOwner, checkAddress, findNamesInside } from "./address";
import { saveVerdict, toAddressStatus } from "./address-verdict";

/** New names judged for one company in a day, each a call to a model. */
const MAX_DAILY_VERDICTS = 40;

/**
 * `checkAddress` for a name someone just picked, asking a model whose name it is when nobody did
 * yet. Only behind a person's or their tool's POST, for a company the caller checked they may act
 * for. `limited` once the company asked about too many names today.
 */
export async function checkPickedAddress({ owner, slug }: { owner: AddressOwner; slug: string }) {
  const status = await checkAddress({ owner, slug, tx: prisma });

  if (status !== "unchecked") {
    return status;
  }

  const { domain, name, organizationId } = owner;

  const isCounted = await withTeamLocked(organizationId, (tx) =>
    countOnceToday(tx, {
      key: `brand-address-verdicts:${organizationId}`,
      limit: MAX_DAILY_VERDICTS,
    }),
  );

  if (!isCounted) {
    return "limited" as const;
  }

  const others = await findNamesInside({ owner, slug });

  const { data } = await checkBrandAddress({
    address: slug,
    company: name,
    domain,
    others: others.map((other) => `${other.name} (${other.domain ?? "no website"})`),
  });

  await saveVerdict({ organizationId, slug, tx: prisma, verdict: data.verdict });
  return toAddressStatus(data.verdict);
}
