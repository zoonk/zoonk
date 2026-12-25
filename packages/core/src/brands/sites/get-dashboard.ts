import "server-only";
import { db, foundRow } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { headers } from "next/headers";
import { siteTag } from "../../cache/tags";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { getPersonName } from "../_utils/person-name";
import { type BrandRole } from "../team/roles";
import { requestSiteHost } from "./request";
import { siteAccount } from "./site-auth";

export type BrandDashboard = {
  company: {
    /** Where its page lives: its own domain once that works, or its zoonk.app address. */
    address: string;
    color: string | null;
    id: string;
    languages: string[];
    logo: string | null;
    name: string;
    slug: string;
  };
  person: { email: string; id: string; image: string | null; name: string; role: BrandRole };
  subscribed: boolean;
};

/** Someone logged in on this site who isn't on its team needs another account, not another login. */
async function hasAccountHere(): Promise<boolean> {
  const request = await headers();
  const host = requestSiteHost(request);
  const account = host ? await siteAccount({ host, request }) : null;
  return account !== null && !account.user.isAnonymous;
}

/** Whose dashboard this is and who opened it. */
export async function getBrandDashboard(
  organizationId?: string,
): Promise<BrandRefusal | (BrandDashboard & { status: "ready" })> {
  "use cache: private";

  const reader = await getBrandReader(organizationId);

  if (reader.status === "unauthorized" && (await hasAccountHere())) {
    return { status: "notFound" };
  }

  if (reader.status !== "ready") {
    return reader;
  }

  cacheTag(siteTag(reader.organizationId));

  const [company, person] = await Promise.all([
    db.query.organizations
      .findFirst({
        columns: { logo: true, name: true },
        where: { id: reader.organizationId },
        with: {
          brandDomain: { columns: { hostname: true, verifiedAt: true } },
          brandSite: { columns: { color: true, languages: true } },
        },
      })
      .then(foundRow),
    db.query.users
      .findFirst({
        columns: { email: true, image: true, name: true },
        where: { id: reader.userId },
      })
      .then(foundRow),
  ]);

  return {
    company: {
      address:
        reader.subscribed && company.brandDomain?.verifiedAt
          ? company.brandDomain.hostname
          : `${reader.slug}.zoonk.app`,
      color: company.brandSite?.color ?? null,
      id: reader.organizationId,
      languages: company.brandSite?.languages ?? [],
      logo: company.logo,
      name: company.name,
      slug: reader.slug,
    },
    person: { ...person, id: reader.userId, name: getPersonName(person), role: reader.role },
    status: "ready",
    subscribed: reader.subscribed,
  };
}
