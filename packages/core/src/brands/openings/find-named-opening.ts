import "server-only";
import { prisma } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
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
 * at haldenbikes.com or halden.com, never at jobs-halden.com.
 */
function isNameOfDomain({ domain, name }: { domain: string | null; name: string }): boolean {
  const label = toWords(domain?.split(".")[0] ?? "").join("");
  const words = toWords(name);
  return words.some((_, index) => words.slice(0, index + 1).join("") === label);
}

/** A name isn't unique either, so one two companies share points to neither. */
async function findCompany(name: string) {
  const companies = await prisma.organization.findMany({
    select: {
      brandSite: { select: { color: true } },
      domain: true,
      logo: true,
      name: true,
      slug: true,
    },
    where: {
      brandSite: { claimedAt: { not: null }, removedAt: null, state: "ready" },
      name: { equals: name.trim(), mode: "insensitive" },
    },
  });

  const theirs = companies.filter((company) => isNameOfDomain(company));
  return theirs.length === 1 ? theirs[0] : undefined;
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

  const { brandSite, logo, name, slug } = company;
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
    ? { company: { color: brandSite?.color ?? null, logo, name, slug }, opening }
    : null;
}
