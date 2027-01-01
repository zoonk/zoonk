import "server-only";
import { db, foundRow } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { listCompanyFonts } from "../look/company-fonts";
import { findCompanyWebsite } from "../look/company-website";
import { type CompanyFont } from "../look/draw-look";
import { toCompanyLook } from "../look/get-company-look";
import { type CompanyLook } from "../look/look-contract";
import { type BrandRole } from "../team/roles";

type BrandPageWords = {
  language: string;
  /** Under the page's name; null until it's written. */
  line: string | null;
};

export type EditableBrandPage = {
  company: { color: string | null; logo: string | null; look: CompanyLook | null; name: string };
  /** The company's own typefaces, the newest first. */
  fonts: CompanyFont[];
  /** The languages its words are ready in, the main one first. */
  languages: string[];
  /** Its pages on social networks, in the order shown. Null until somebody looked for them. */
  links: string[] | null;
  page: BrandPageWords | null;
  role: BrandRole;
  subscribed: boolean;
  /** Where its look can be read again, such as `acme.com`. Null for one that named no website. */
  website: string | null;
};

/** A company's page as its team edits it, in one of its languages, or in its main one. */
export async function getBrandPage({
  language,
  organizationId,
}: { language?: string; organizationId?: string } = {}): Promise<
  BrandRefusal | (EditableBrandPage & { status: "ready" })
> {
  "use cache: private";

  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  cacheTag(siteTag(reader.organizationId));

  const [{ brandPages, brandSite, links, logo, name }, fonts, website] = await Promise.all([
    db.query.organizations
      .findFirst({
        columns: { links: true, logo: true, name: true },
        where: { id: reader.organizationId },
        with: {
          brandPages: { columns: { language: true, line: true } },
          brandSite: { columns: { color: true, languages: true, look: true } },
        },
      })
      .then(foundRow),
    listCompanyFonts({ organizationId: reader.organizationId }),
    findCompanyWebsite(reader.organizationId),
  ]);

  const pages = (brandSite?.languages ?? []).flatMap(
    (offered) => brandPages.find((page) => page.language === offered) ?? [],
  );

  const page = pages.find((written) => written.language === language) ?? pages[0];

  return {
    company: {
      color: brandSite?.color ?? null,
      logo,
      look: toCompanyLook(brandSite?.look ?? null),
      name,
    },
    fonts,
    languages: pages.map((written) => written.language),
    links,
    page: page ?? null,
    role: reader.role,
    status: "ready",
    subscribed: reader.subscribed,
    website: website && new URL(website).hostname.replace(/^www\./u, ""),
  };
}
