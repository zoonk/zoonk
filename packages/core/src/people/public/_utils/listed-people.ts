import { type AnyPgColumn, type Filter, type SQL, asc, db, sql } from "@zoonk/db";
import { type RoleRow, sortRoles, toHeadline } from "../../_utils/experience";
import { IS_PUBLIC_PERSON, ROLE_COMPANY } from "../../_utils/page-rows";
import { toPersonSummary } from "../../_utils/person-summary";
import { type PersonSummary } from "../contract";

export type ListedPerson = { summary: PersonSummary; userId: string };

/** Someone who works there now, as an email or the company's team proved, and shows it. */
export function worksAt(organizationId: string) {
  return {
    OR: [{ confirmedAt: { isNotNull: true } }, { emailProvedAt: { isNotNull: true } }],
    isCurrent: true,
    isShown: true,
    kind: "work",
    organizationId,
  } satisfies Filter<"profileRoles">;
}

/** Their job at that company, or null until its team confirms the title. */
function findConfirmedJob({ company, roles }: { company: string; roles: readonly RoleRow[] }) {
  const job = sortRoles(roles).find(
    ({ confirmedAt, isCurrent, organizationId }) =>
      organizationId === company && isCurrent && confirmedAt !== null,
  );

  return job ? toHeadline(job) : null;
}

/** Without accents or capitals, so "joao" finds "João". `text` is normalized already. */
export function foldedMatch(column: AnyPgColumn, text: string): SQL {
  return sql`strpos(regexp_replace(normalize(lower(${column}), NFD), '[\u0300-\u036F]', '', 'g'), ${text}) > 0`;
}

/** `company`: the one whose list it is, which shows what they do there and nothing unconfirmed. */
export async function readListedPeople({
  company,
  limit,
  offset = 0,
  where,
}: {
  company?: string;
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

  return people.flatMap(({ id, profile, username, ...person }) => {
    if (!profile || !username) {
      return [];
    }

    const summary = toPersonSummary({ ...person, profile, username });

    return [
      {
        summary: company
          ? { ...summary, now: findConfirmedJob({ company, roles: person.profileRoles }) }
          : summary,
        userId: id,
      },
    ];
  });
}
