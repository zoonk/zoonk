import "server-only";
import { getBrandActor } from "../_utils/brand-actor";
import { suggestAddress } from "./address";
import { readAddressOwner } from "./change-address";
import { checkPickedAddress } from "./check-picked-address";

/** The company an owner picks an address for, on its own site; null for anyone else. */
async function readOwnAddress() {
  const actor = await getBrandActor({ role: "owner" });
  const owner = actor.status === "ready" ? await readAddressOwner(actor) : null;
  return owner && actor.status === "ready" ? { owner, slug: actor.slug } : null;
}

/** Whether the company whose site this is can have the address its owner types. */
export async function checkSiteAddress(slug: string) {
  const own = await readOwnAddress();
  return own ? checkPickedAddress({ owner: own.owner, slug }) : ("refused" as const);
}

/** The address going live starts from: the short one its website spells, while it's free. */
export async function suggestSiteAddress(): Promise<string | null> {
  const own = await readOwnAddress();
  return own && suggestAddress({ ...own.owner, slug: own.slug });
}
