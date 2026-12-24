import "server-only";
import { listOf, prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { headers } from "next/headers";
import { siteTag } from "../../cache/tags";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { getPersonName } from "../_utils/person-name";
import { type BrandRole } from "../team/roles";
import { requestSiteHost } from "./request";
import { siteIdentity } from "./site-auth";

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
  const account = host ? await siteIdentity({ host, request }) : null;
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
    prisma.orm.public.Organization.where({ id: reader.organizationId })
      .select("logo", "name")
      .include("brandDomain", (brandDomain) => brandDomain.select("hostname", "verifiedAt"))
      .include("brandSite", (brandSite) => brandSite.select("color", "languages"))
      .firstOrThrow(),
    prisma.orm.public.User.where({ id: reader.userId })
      .select("email", "image", "name")
      .firstOrThrow(),
  ]);

  return {
    company: {
      address:
        reader.subscribed && company.brandDomain?.verifiedAt
          ? company.brandDomain.hostname
          : `${reader.slug}.zoonk.app`,
      color: company.brandSite?.color ?? null,
      id: reader.organizationId,
      languages: listOf(company.brandSite?.languages ?? null),
      logo: company.logo,
      name: company.name,
      slug: reader.slug,
    },
    person: { ...person, id: reader.userId, name: getPersonName(person), role: reader.role },
    status: "ready",
    subscribed: reader.subscribed,
  };
}
