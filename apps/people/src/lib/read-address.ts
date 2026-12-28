import "server-only";
import { type PersonAt, findPersonAt } from "@zoonk/core/people/public/find-person-at";
import { cacheLife } from "next/cache";
import { address as getHost } from "next/root-params";
import { UNLISTED_ADDRESS } from "./unlisted";

/** A page's copy is kept until a write says it changed, and checked again every 15 minutes in case nobody did. */
async function readAddress(host: string): Promise<PersonAt | null> {
  "use cache: remote";

  cacheLife("page");

  // What the build writes, which has no database to ask on every machine.
  return host === UNLISTED_ADDRESS ? null : findPersonAt(host);
}

/** The address this request is for. */
export async function readThisAddress(): Promise<PersonAt | null> {
  const host = await getHost();
  return host ? readAddress(host) : null;
}

/** For a file about somebody, such as their sitemap. */
export async function readPersonAt(host: string) {
  const found = await readAddress(host);
  return found?.status === "here" ? found.person : null;
}
