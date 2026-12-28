import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { host } from "next/root-params";
import { ADDRESSES } from "./fixtures";
import { type PublicPerson } from "./person";

/** Who lives at an address, or where it sends its visitors now. */
export type Address = { person: PublicPerson; url: null } | { person: null; url: string };

/** A page's copy is kept until a write says it changed, and checked again every 15 minutes in case nobody did. */
export async function readAddress(address: string): Promise<Address | null> {
  "use cache";

  cacheLife("page");
  cacheTag(`person-name:${address}`);

  return ADDRESSES.get(address) ?? null;
}

/** The address this request is for. */
export async function readThisAddress(): Promise<Address | null> {
  const address = await host();
  return address ? readAddress(address) : null;
}
