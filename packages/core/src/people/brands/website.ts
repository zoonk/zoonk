import "server-only";
import { judgeBrandSite } from "@zoonk/ai/tasks/brands/brand-site-kind";
import { type BrandDescription } from "@zoonk/ai/tasks/brands/describe-brand";
import { findRoleBrand } from "@zoonk/ai/tasks/research/find-role-brand";
import { db, tables } from "@zoonk/db";
import { getPublicSuffix } from "tldts";
import { getPublicBrandWhere } from "../../brands/directory/list-brands";
import { companyAddress } from "../../brands/pages/address";
import { isTrueLine } from "../../brands/pages/brand-page-claims";
import { decideBrandPage } from "../../brands/pages/brand-page-policy";
import { type BrandSite, readBrandSite } from "../../brands/pages/read-brand-site";
import { saveFoundLinks } from "../../brands/words/save-found-links";
import { saveBrand } from "../../library/products/save-brand";
import { type Lookup } from "./matches";

type Result =
  | { cancelled: true }
  | { organizationId: string | null }
  | { site: BrandSite }
  | { domain: string };

export async function findWebsite({
  city,
  country,
  key,
  runId,
}: Lookup & { city: string | null; country: string | null }): Promise<Result> {
  const role = await db.query.profileRoles.findFirst({
    columns: { kind: true, placeName: true },
    where: { lookupKey: key },
  });

  const none = { organizationId: null };

  if (!role) {
    return { cancelled: true };
  }

  const { data } = await findRoleBrand({
    analytics: { contentScope: "personal", traceId: runId },
    city,
    country,
    kind: role.kind,
    name: role.placeName,
  });

  const address = data.website && companyAddress(data.website);

  if (!address || !data.website) {
    return none;
  }

  const known = await db.query.organizations.findFirst({
    columns: { id: true },
    where: { AND: [getPublicBrandWhere()], domain: address.domain },
  });

  if (known) {
    return { organizationId: known.id };
  }

  const reserved = await db.query.organizations.findFirst({
    columns: { id: true },
    where: { brandSite: true, domain: address.domain },
  });

  if (reserved) {
    return none;
  }

  const reading = await readBrandSite(data.website);

  if (
    (reading.status === "unreachable" ? reading.domain : reading.site.domain) !== address.domain
  ) {
    return none;
  }

  return reading.status === "read" ? { site: reading.site } : { domain: address.domain };
}

const PUBLIC_BODY_LABELS = new Set(["gob", "gouv", "gov", "govt", "gub", "mil"]);

const PUBLIC_BODY_SUFFIXES = new Set([
  "def.br",
  "gc.ca",
  "go.jp",
  "go.kr",
  "gv.at",
  "jus.br",
  "kommune.no",
  "leg.br",
  "lg.jp",
  "mp.br",
  "police.uk",
]);

/** Whether a country keeps this ending for its public bodies, so nobody there is posing as one. */
function isPublicBody(domain: string) {
  const suffix = getPublicSuffix(domain) ?? "";

  return (
    PUBLIC_BODY_SUFFIXES.has(suffix) ||
    suffix.split(".").some((label) => PUBLIC_BODY_LABELS.has(label))
  );
}

export async function canMakePage({ site, runId }: { site: BrandSite; runId: string }) {
  const { kind } = await judgeBrandSite({
    analytics: { traceId: runId },
    domain: site.domain,
    pages: site.pages,
  });

  return kind === "government" ? isPublicBody(site.domain) : decideBrandPage(kind) === "make";
}

export type Description = BrandDescription & { language: string };

export async function saveWebsite({
  descriptions,
  site,
}: {
  descriptions: Description[];
  site: BrandSite;
}) {
  const [main] = descriptions;

  if (!main || !main.name || !isTrueLine({ line: main.line, pages: site.pages })) {
    return null;
  }

  const brand = await saveBrand({
    description: main.line,
    domain: site.domain,
    name: main.name,
    website: site.url,
  });

  if (brand.kind !== "brand") {
    return null;
  }

  return db.transaction(async (tx) => {
    const current = await tx.query.brandSites.findFirst({
      columns: { organizationId: true },
      where: { organizationId: brand.id },
    });

    if (current) {
      const existing = await tx.query.organizations.findFirst({
        columns: { id: true },
        where: { AND: [getPublicBrandWhere()], id: brand.id },
      });

      return existing?.id ?? null;
    }

    const lines = descriptions
      .filter(({ line }) => isTrueLine({ line, pages: site.pages }))
      .map(({ language, line }) => ({ example: "", language, line, organizationId: brand.id }));

    await tx.insert(tables.brandPages).values(lines).onConflictDoNothing();

    if (site.links) {
      await saveFoundLinks(tx, { links: site.links, organizationId: brand.id });
    }

    return brand.id;
  });
}
