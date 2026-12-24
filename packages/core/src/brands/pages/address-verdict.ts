import "server-only";
import { type BrandAddressVerdict } from "@zoonk/ai/tasks/brands/check-brand-address";
import { type TransactionClient } from "@zoonk/db";
import { MS_PER_WEEK } from "@zoonk/utils/date";

type Asked = { organizationId: string; slug: string; tx: TransactionClient };

const FITS = "fits" satisfies BrandAddressVerdict;

/** What each verdict comes to: someone else's name reads like a taken one, and the rest never opens. */
const STATUSES = {
  fits: "available",
  offensive: "reserved",
  platform: "reserved",
  someoneElse: "taken",
} as const satisfies Record<BrandAddressVerdict, string>;

export function toAddressStatus(verdict: BrandAddressVerdict) {
  return STATUSES[verdict];
}

function identify({ organizationId, slug }: Omit<Asked, "tx">) {
  return `brand-address:${organizationId}:${slug}`;
}

function isVerdict(value: string): value is BrandAddressVerdict {
  return Object.hasOwn(STATUSES, value);
}

/** Kept long enough for whoever approves the change later, so one name is judged once. */
export async function saveVerdict({
  tx,
  verdict,
  ...asked
}: Asked & { verdict: BrandAddressVerdict }) {
  await tx.orm.public.Verification.create({
    expiresAt: new Date(Date.now() + MS_PER_WEEK),
    identifier: identify(asked),
    value: verdict,
  });
}

/** What was decided about a name this company asked for, or `unchecked`. Two at once may both decide. */
export async function readVerdict({ tx, ...asked }: Asked) {
  const saved = await tx.orm.public.Verification.where({ identifier: identify(asked) })
    .where((verification) => verification.expiresAt.gt(new Date()))
    .select("value")
    .all();

  const verdicts = saved.map(({ value }) => value).filter((value) => isVerdict(value));
  const refused = verdicts.find((verdict) => verdict !== FITS);

  return verdicts.length > 0 ? toAddressStatus(refused ?? FITS) : ("unchecked" as const);
}
