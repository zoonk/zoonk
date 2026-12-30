import { type Filter, asc, db, sql } from "@zoonk/db";
import { getPublicBrandWhere } from "../../brands/directory/list-brands";

export function linkedTo(organizationId: string) {
  return {
    NOT: { refusedOrganizationIds: { arrayContains: [organizationId] } },
    organizationId,
  } satisfies Filter<"profileRoles">;
}

/** What a job says about its company. */
export const ROLE_COMPANY = {
  columns: {
    domain: true,
    id: true,
    kind: true,
    logo: true,
    logoColor: true,
    name: true,
    slug: true,
  },
  where: getPublicBrandWhere(),
  with: { brandSite: { columns: { claimedAt: true, color: true, removedAt: true, state: true } } },
} as const;

/**
 * Whose page anyone may read. It holds on its own whatever a write forgot: nobody's page is public
 * before the day they were sure to be an adult.
 */
export const IS_PUBLIC_PERSON = {
  OR: [{ banned: false }, { banned: { isNull: true } }],
  isAnonymous: false,
  profile: { RAW: (row) => sql`${row.adultOn} <= ${row.publishedAt}`, removedAt: { isNull: true } },
  username: { isNotNull: true },
} satisfies Filter<"users">;

/**
 * Someone's page with its rows. `shown` leaves the hidden ones in the database: every read of
 * somebody else's page asks for that, and only one's own page asks for `all`.
 */
export async function readPageRows({
  rows,
  where,
}: {
  rows: "all" | "shown";
  where: Filter<"users">;
}) {
  const visible = rows === "shown" ? { isShown: true } : {};

  const row = await db.query.users.findFirst({
    columns: { id: true, image: true, name: true, username: true },
    where,
    with: {
      interests: {
        orderBy: (interest) => [asc(interest.position), asc(interest.id)],
        where: visible,
        with: { product: { columns: { organizationId: true } } },
      },
      profile: true,
      profileLinks: { orderBy: (link) => [asc(link.position), asc(link.id)], where: visible },
      profileRoles: { where: visible, with: { organization: ROLE_COMPANY } },
      profileSkills: {
        orderBy: (skill) => [asc(skill.position), asc(skill.id)],
        where: visible,
        with: { certificate: true, uses: true },
      },
      progress: true,
      projects: { orderBy: (project) => [asc(project.position), asc(project.id)], where: visible },
      skillTests: {
        columns: { asked: true, key: true, kind: true },
        orderBy: { finishedAt: "asc" },
        where: { passed: true },
      },
    },
  });

  return row ?? null;
}

export type PageRows = NonNullable<Awaited<ReturnType<typeof readPageRows>>>;

/** The products named among someone's interests whose own page anyone can open. */
export async function readInterestProducts(rows: PageRows) {
  const ids = rows.interests.flatMap(({ productId }) => productId ?? []);

  if (ids.length === 0) {
    return new Map<string, { brandSlug: string; name: string; slug: string }>();
  }

  const products = await db.query.products.findMany({
    columns: { id: true, name: true, slug: true },
    where: { archivedAt: { isNull: true }, id: { in: ids }, organization: getPublicBrandWhere() },
    with: { organization: { columns: { slug: true } } },
  });

  return new Map(
    products.map(({ id, name, organization, slug }) => [
      id,
      { brandSlug: organization.slug, name, slug },
    ]),
  );
}

export type InterestProducts = Awaited<ReturnType<typeof readInterestProducts>>;
