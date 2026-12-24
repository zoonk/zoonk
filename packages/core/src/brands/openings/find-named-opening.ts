import "server-only";
import { and, likePattern, prisma } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { parse } from "tldts";
import { type NamedOpening } from "./contract";
import { getBrandOpening, listBrandOpenings } from "./get-openings";

function toWords(text: string): string[] {
  return normalizeString(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** How many words one title has beyond the other, when it holds all of its words. */
function countExtraWords(one: string, other: string): number | null {
  const [short = [], long = []] = [toWords(one), toWords(other)].toSorted(
    (a, b) => a.length - b.length,
  );

  return short.length > 0 && short.every((word) => long.includes(word))
    ? long.length - short.length
    : null;
}

/**
 * A company writes its own name, so only its proven address says it's really theirs: “Halden Bikes”
 * at haldenbikes.com, never at halden.com or on a platform anyone can host on, like github.io.
 */
function isNameOfDomain({ domain, name }: { domain: string | null; name: string }): boolean {
  const { domainWithoutSuffix, isPrivate } = parse(domain ?? "", { allowPrivateDomains: true });
  const label = toWords(domainWithoutSuffix ?? "").join("");
  return label !== "" && !isPrivate && toWords(name).join("") === label;
}

/** A name isn't unique either, so one two companies share points to neither. */
async function findCompany(name: string) {
  const companies = await prisma.orm.public.Organization.where((row) =>
    and(
      row.brandSite.some((brandSite) =>
        and(
          brandSite.claimedAt.isNotNull(),
          brandSite.removedAt.isNull(),
          brandSite.state.eq("ready"),
        ),
      ),
      row.name.ilike(likePattern.equals(name.trim())),
    ),
  )
    .select("domain", "logo", "name", "slug")
    .include("brandSite", (brandSite) => brandSite.select("color"))
    .all();

  const theirs = companies.filter((company) => isNameOfDomain(company));
  const [company] = theirs;
  return theirs.length === 1 && company?.domain ? { ...company, domain: company.domain } : null;
}

/**
 * The open job someone named in their goal, like “support engineer at Acme”: the company by its
 * name, and the job whose title says the same with the fewest other words.
 */
export async function findNamedOpening({
  companyName,
  jobTitle,
  language,
}: {
  companyName: string;
  jobTitle: string;
  language: string;
}): Promise<NamedOpening | null> {
  const company = await findCompany(companyName);

  if (!company) {
    return null;
  }

  const { brandSite, domain, logo, name, slug } = company;
  const openings = (await listBrandOpenings(slug)) ?? [];

  const [closest] = openings
    .flatMap((opening) => {
      const extra = countExtraWords(jobTitle, opening.title);
      return extra === null ? [] : [{ extra, slug: opening.slug }];
    })
    .toSorted((one, other) => one.extra - other.extra);

  const opening =
    closest && (await getBrandOpening({ brandSlug: slug, language, openingSlug: closest.slug }));

  return opening?.isOpen
    ? { company: { color: brandSite?.color ?? null, domain, logo, name, slug }, opening }
    : null;
}
