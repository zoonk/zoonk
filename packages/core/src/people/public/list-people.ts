import "server-only";
import { and, db, eq, getAddressWhere, isNotNull, matching, sql, tables } from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { normalizeString } from "@zoonk/utils/string";
import { cacheTag } from "next/cache";
import { getPublicBrandWhere } from "../../brands/directory/list-brands";
import { getPersonCacheTag, siteTag } from "../../cache/tags";
import { RUNS_ITS_PAGE } from "../_utils/page-rows";
import { type ListedPerson, foldedMatch, readListedPeople, worksAt } from "./_utils/listed-people";
import { type PersonSummary } from "./contract";

/** Each person's tag goes on the list, and a cached read holds 128 at most. */
export const PEOPLE_PAGE_SIZE = 48;

const JOB_PEOPLE = 12;

/** Whatever takes one of them back takes the list with it. */
function tagPeople(people: readonly ListedPerson[]): PersonSummary[] {
  if (people.length > 0) {
    cacheTag(...people.map(({ userId }) => getPersonCacheTag(userId)));
  }

  return people.map(({ summary }) => summary);
}

/** PostgreSQL takes no null character. */
function toSearchText(query: string): string {
  return normalizeString(query.replaceAll("\0", ""));
}

async function findCompany(brandSlug: string) {
  return db.query.organizations.findFirst({
    columns: { id: true },
    where: { AND: [getAddressWhere(brandSlug), RUNS_ITS_PAGE] },
  });
}

/** The people who work at a company now and show it, by name. Their title waits for its team's yes. */
export async function listCompanyPeople({
  brandSlug,
  page = 1,
}: {
  brandSlug: string;
  page?: number;
}): Promise<PersonSummary[]> {
  "use cache";

  const company = await findCompany(brandSlug);

  if (!company) {
    return [];
  }

  cacheTag(siteTag(company.id));

  const people = await readListedPeople({
    company: company.id,
    limit: PEOPLE_PAGE_SIZE,
    offset: (page - 1) * PEOPLE_PAGE_SIZE,
    where: { profileRoles: worksAt(company.id) },
  });

  return tagPeople(people);
}

/** Those of a company's people with these words in their name, or in a title its team confirmed. */
export async function searchCompanyPeople({
  brandSlug,
  query,
}: {
  brandSlug: string;
  query: string;
}): Promise<PersonSummary[]> {
  const [company, text] = [await findCompany(brandSlug), toSearchText(query)];

  if (!company || !text) {
    return [];
  }

  const { profileRoles, users } = tables;
  const hasTitle = and(isNotNull(profileRoles.confirmedAt), foldedMatch(profileRoles.title, text));

  // From the company's own jobs outward, so it never reads through everyone with a page.
  const found = await db
    .selectDistinct({ id: profileRoles.userId })
    .from(profileRoles)
    .innerJoin(users, eq(users.id, profileRoles.userId))
    .where(
      and(
        matching.profileRoles(worksAt(company.id)),
        sql`(${foldedMatch(users.name, text)} OR ${hasTitle})`,
      ),
    );

  if (found.length === 0) {
    return [];
  }

  const people = await readListedPeople({
    company: company.id,
    limit: PEOPLE_PAGE_SIZE,
    where: { id: { in: found.map(({ id }) => id) } },
  });

  return people.map(({ summary }) => summary);
}

/** The people a company confirmed in the job it's hiring for, by the job's own title. */
export async function listOpeningPeople({
  brandSlug,
  openingSlug,
}: {
  brandSlug: string;
  openingSlug: string;
}): Promise<PersonSummary[]> {
  "use cache";

  const company = await findCompany(brandSlug);

  const opening =
    company &&
    (await db.query.brandOpenings.findFirst({
      columns: { title: true },
      where: { organizationId: company.id, slug: openingSlug },
    }));

  if (!company || !opening) {
    return [];
  }

  cacheTag(siteTag(company.id));

  const people = await readListedPeople({
    company: company.id,
    limit: JOB_PEOPLE,
    where: {
      profileRoles: {
        AND: [worksAt(company.id), { confirmedAt: { isNotNull: true } }],
        title: { ilike: escapeLike(opening.title.trim()) },
      },
    },
  });

  return tagPeople(people);
}

/** The people who use a product and chose to be named on its page. */
export async function listProductPeople({
  brandSlug,
  page = 1,
  productSlug,
}: {
  brandSlug: string;
  page?: number;
  productSlug: string;
}): Promise<PersonSummary[]> {
  "use cache";

  const product = await db.query.products.findFirst({
    columns: { id: true, organizationId: true },
    where: {
      archivedAt: { isNull: true },
      organization: { AND: [getPublicBrandWhere(), getAddressWhere(brandSlug)] },
      slug: productSlug,
    },
  });

  if (!product) {
    return [];
  }

  cacheTag(siteTag(product.organizationId));

  const people = await readListedPeople({
    limit: PEOPLE_PAGE_SIZE,
    offset: (page - 1) * PEOPLE_PAGE_SIZE,
    where: {
      interests: { isShown: true, onProductPage: true, productId: product.id, verb: "use" },
    },
  });

  return tagPeople(people);
}

/** Published people by name or by the start of their username. */
export async function searchPeople({
  limit,
  query,
}: {
  limit: number;
  query: string;
}): Promise<PersonSummary[]> {
  const text = toSearchText(query).replace(/^@/u, "");

  if (!text) {
    return [];
  }

  const people = await readListedPeople({
    limit,
    where: {
      OR: [
        { RAW: (row) => foldedMatch(row.name, text) },
        { username: { like: `${escapeLike(text)}%` } },
      ],
    },
  });

  return people.map(({ summary }) => summary);
}
