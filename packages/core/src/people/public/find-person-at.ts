import "server-only";
import { db } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getPersonHostCacheTag, getPersonNameCacheTag } from "../../cache/tags";
import { getPersonAddress, readPersonHost } from "../addresses/person-addresses";
import { findPublicPage } from "./_utils/public-page";
import { type PublicPerson, type PublicProject } from "./contract";
import { findMovedPage } from "./find-moved-page";

/** Who a host opens, or where it sends its visitors: a page nobody pays an address for is on Zoonk. */
export type PersonAt =
  | { person: PublicPerson; projects: PublicProject[]; status: "here" }
  | { status: "moved"; url: string };

async function findDomainOwner(hostname: string): Promise<string | null> {
  cacheTag(getPersonHostCacheTag(hostname));

  const domain = await db.query.siteDomains.findFirst({
    columns: { userId: true },
    where: { hostname, verifiedAt: { isNotNull: true } },
  });

  return domain?.userId ?? null;
}

async function findPage(host: string) {
  const username = readPersonHost(host);

  if (username) {
    cacheTag(getPersonNameCacheTag(username));
    return findPublicPage({ username });
  }

  const id = await findDomainOwner(host);
  return id ? findPublicPage({ id }) : null;
}

async function findMovedTo(host: string): Promise<PersonAt | null> {
  const left = readPersonHost(host);
  const username = left && (await findMovedPage(left));
  const page = username ? await findPublicPage({ username }) : null;

  return page
    ? { status: "moved", url: (page.person.addresses.site ?? page.person.addresses.page).url }
    : null;
}

/**
 * The page at somebody's own address. Call it inside a cached read: it tags that read with everything
 * that changes its answer. Null for a host nobody has, and while their page isn't public.
 */
export async function findPersonAt(host: string): Promise<PersonAt | null> {
  const page = await findPage(host);

  if (!page) {
    return findMovedTo(host);
  }

  const { person, projects } = page;

  return person.addresses.site
    ? { person, projects, status: "here" }
    : { status: "moved", url: getPersonAddress(person.username).url };
}
