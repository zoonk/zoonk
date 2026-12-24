import "server-only";
import { type BrandActor, getBrandActor } from "../_utils/brand-actor";
import { storeBrandAction } from "../approvals/request-brand-action";
import { addressSchema, readAddressOwner, refuseAddress } from "./change-address";
import { checkPickedAddress } from "./check-picked-address";

/** Internal: `actor` was checked as an owner. The name is judged here, so opening the approval asks no model. */
export async function storeAddressChange(actor: BrandActor, slug: string) {
  const owner = await readAddressOwner(actor);
  const status = owner ? await checkPickedAddress({ owner, slug }) : "refused";

  return status === "available"
    ? storeBrandAction(actor, { input: { slug }, kind: "changeAddress" })
    : refuseAddress(status);
}

/** An owner asks, on their company's site, for its page to move to another address. */
export async function requestAddressChange(slug: unknown) {
  const parsed = addressSchema.safeParse(slug);

  if (!parsed.success) {
    return { status: "invalid" as const };
  }

  const actor = await getBrandActor({ role: "owner" });
  return actor.status === "ready" ? storeAddressChange(actor, parsed.data) : actor;
}
