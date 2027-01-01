import { type AnyPgColumn, type Filter, type SQL, asc, db, sql } from "@zoonk/db";
import { type RoleRow, sortRoles, toHeadline } from "../../_utils/experience";
import { IS_PUBLIC_PERSON, ROLE_COMPANY, linkedTo } from "../../_utils/page-rows";
import { toPersonSummary } from "../../_utils/person-summary";
import { findSubscribers } from "../../_utils/subscribers";
import { type PersonSummary } from "../contract";

export type ListedPerson = { summary: PersonSummary; userId: string };

type Company = { id: string; brandSite: { claimedAt: Date | null } | null };

export function worksAt(company: Company) {
  return {
    ...(company.brandSite?.claimedAt && {
      OR: [{ confirmedAt: { isNotNull: true } }, { emailProvedAt: { isNotNull: true } }],
    }),
    isCurrent: true,
    isShown: true,
    kind: "work",
    ...linkedTo(company.id),
  } satisfies Filter<"profileRoles">;
}

function findJob({ company, roles }: { company: Company; roles: readonly RoleRow[] }) {
  const job = sortRoles(roles).find(
    ({ confirmedAt, isCurrent, kind, organizationId, refusedOrganizationIds }) =>
      kind === "work" &&
      organizationId === company.id &&
      !refusedOrganizationIds.includes(company.id) &&
      isCurrent &&
      (!company.brandSite?.claimedAt || confirmedAt !== null),
  );

  return job ? toHeadline(job) : null;
}

/** Without accents or capitals, so "joao" finds "João". `text` is normalized already. */
export function foldedMatch(column: AnyPgColumn, text: string): SQL {
  return sql`strpos(regexp_replace(normalize(lower(${column}), NFD), '[\u0300-\u036F]', '', 'g'), ${text}) > 0`;
}

/** `company`: the one whose list it is, which shows what they do there with a title its team confirmed if it runs the page. */
export async function readListedPeople({
  company,
  limit,
  offset = 0,
  where,
}: {
  company?: Company;
  limit: number;
  offset?: number;
  where: Filter<"users">;
}): Promise<ListedPerson[]> {
  const people = await db.query.users.findMany({
    columns: { id: true, image: true, name: true, username: true },
    limit,
    offset,
    orderBy: (row) => [asc(row.name), asc(row.id)],
    where: { AND: [IS_PUBLIC_PERSON, where] },
    with: {
      profile: { columns: { line: true, showsPhoto: true } },
      profileRoles: { where: { isShown: true }, with: { organization: ROLE_COMPANY } },
    },
  });

  const subscribers = await findSubscribers(people.map(({ id }) => id));

  return people.flatMap(({ id, profile, username, ...person }) => {
    if (!profile || !username) {
      return [];
    }

    const summary = toPersonSummary({
      ...person,
      id,
      isSubscriber: subscribers.has(id),
      profile,
      username,
    });

    return [
      {
        summary: company
          ? { ...summary, now: findJob({ company, roles: person.profileRoles }) }
          : summary,
        userId: id,
      },
    ];
  });
}
