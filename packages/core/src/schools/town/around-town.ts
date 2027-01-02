import "server-only";
import { asc, db } from "@zoonk/db";
import { readContracts } from "../../contracts/read-contracts";
import { isOwnTrial } from "../../contracts/trials";
import {
  type OfficialTown,
  guessTowns,
  listOfficialTowns,
  matchTowns,
  toCountry,
} from "../official-schools/official-towns";
import { type LineState, readTownLine } from "./town-line";

/**
 * What's around a town and its schools: names of places, lines of official lists and who asked, read with the
 * ordinary connection before or after a capability's own transaction. Never a school's records.
 */

/** Fewer letters find half of the list. */
export const SHORTEST_SEARCH = 3;

/** The town, by what our team or its own schools already say, or else by the office's name. */
async function guess(townId: string, towns: readonly OfficialTown[]): Promise<OfficialTown[]> {
  const office = await db.query.schools.findFirst({
    columns: { name: true, town: true },
    where: { id: townId },
    with: { schools: { columns: { town: true }, where: { town: { isNotNull: true } } } },
  });

  if (!office) {
    return [];
  }

  const counted = [...Map.groupBy(office.schools, ({ town }) => town)].toSorted(
    ([, a], [, b]) => b.length - a.length,
  );

  const known = office.town ?? counted[0]?.[0];
  const own = towns.filter(({ name }) => name === known);
  return own.length > 0 ? own : guessTowns(towns, office.name);
}

/** Read with nobody checked yet: what's typed, and the towns of a list anybody can download. */
export async function loadTowns({
  inTown,
  schoolId,
  typed,
}: {
  inTown: string | null;
  schoolId: string;
  typed: string;
}) {
  const office = await db.query.schools.findFirst({
    columns: { place: true },
    where: { id: schoolId, kind: "network" },
  });

  const country = toCountry(office?.place ?? "");
  const towns = office ? await listOfficialTowns(country) : [];

  const isTyping = typed.length >= SHORTEST_SEARCH;
  const guessed = inTown || isTyping ? [] : await guess(schoolId, towns);

  // Two of one name are for somebody to pick from.
  const [only, another] = guessed;
  const picked = inTown ? towns.find(({ name }) => name === inTown) : !another && only;

  return {
    country,
    hasList: towns.length > 0,
    inTown: picked ? picked.name : null,
    towns: isTyping ? matchTowns(towns, typed) : guessed,
  };
}

/** The schools of an official line, as what a town may do with it reads them. */
const OPENED = {
  columns: { confirmedAt: true, id: true, parentId: true },
  with: { logins: { columns: { id: true }, limit: 1, orderBy: { id: "asc" } } },
} as const;

export function toOpened<School extends { confirmedAt: Date | null }>({
  confirmedAt,
  ...school
}: School) {
  return { ...school, isConfirmed: confirmedAt !== null };
}

/** Whether each official school is here already, for this town: what anybody who opens one is told. */
export async function readStates(
  townId: string,
  officialSchoolIds: readonly string[],
): Promise<Map<string, LineState>> {
  const [asks, schools] = await Promise.all([
    db.query.schoolTownAsks.findMany({ where: { townId } }),
    db.query.schools.findMany({
      columns: { confirmedAt: true, id: true, officialSchoolId: true, parentId: true },
      orderBy: (row) => [asc(row.confirmedAt), asc(row.createdAt)],
      where: { officialSchoolId: { in: [...officialSchoolIds] } },
      with: { logins: { columns: { id: true }, limit: 1, orderBy: { id: "asc" } } },
    }),
  ]);

  return new Map(
    [...Map.groupBy(schools, ({ officialSchoolId }) => officialSchoolId ?? "")].map(
      ([lineId, opened]) => [
        lineId,
        readTownLine({ asks, schools: opened.map((school) => toOpened(school)), townId }).state,
      ],
    ),
  );
}

/** A town's own records, and what's around its schools: only names of places, and accounts that asked or said yes. */
export async function readAround(townId: string) {
  const [asks, agreement, schools] = await Promise.all([
    db.query.schoolTownAsks.findMany({
      orderBy: { askedAt: "asc" },
      where: { townId },
      with: {
        school: {
          columns: { id: true, name: true },
          with: { officialSchool: { columns: { name: true }, with: { schools: OPENED } } },
        },
      },
    }),
    db.query.schoolAgreements.findFirst({
      columns: { id: true },
      where: { refusedAt: { isNull: true }, schoolId: townId },
    }),
    db.query.schools.findMany({
      columns: { id: true, joinAskedById: true, officialSchoolId: true },
      where: { logins: false, parentId: townId },
      with: { officialSchool: { columns: { id: true }, with: { schools: OPENED } } },
    }),
  ]);

  const [accounts, contracts] = await Promise.all([
    db.query.users.findMany({
      columns: { email: true, id: true, name: true },
      where: {
        id: {
          in: [
            ...schools.flatMap(({ joinAskedById }) => joinAskedById ?? []),
            ...asks.flatMap(({ acceptedById }) => acceptedById ?? []),
          ],
        },
      },
    }),
    readContracts({
      now: new Date(),
      organizationIds: schools.map(({ id }) => id),
      product: "schools",
    }),
  ]);

  return {
    accounts,
    asks,
    /** Its people are gone, and it had some: a trial starts with the first of them. */
    begunIds: new Set(
      contracts.filter((one) => isOwnTrial(one)).map(({ organizationId }) => organizationId),
    ),
    hasAgreement: agreement !== undefined,
    schools,
  };
}

export async function readPlaceNames(ids: readonly string[]): Promise<Map<string, string>> {
  const places = await db.query.schools.findMany({
    columns: { id: true, name: true },
    where: { id: { in: [...ids] } },
  });

  return new Map(places.map(({ id, name }) => [id, name]));
}

/** A school as its official list has it, since what it calls itself is one more thing a town can't read yet. */
export async function readListedName(id: string): Promise<string> {
  const school = await db.query.schools.findFirst({
    columns: { name: true },
    where: { id },
    with: { officialSchool: { columns: { name: true } } },
  });

  return school?.officialSchool?.name ?? school?.name ?? "";
}

export async function readPlaceName(id: string): Promise<string> {
  const names = await readPlaceNames([id]);
  return names.get(id) ?? "";
}
