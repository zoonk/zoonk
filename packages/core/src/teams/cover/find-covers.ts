import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { readAiPrice } from "../../brands/billing/_utils/ai-price";
import { everyCompanyDb } from "../access/system-db";
import { hasLivePlan } from "../has-live-plan";

/** A company that pays for what somebody learns alone. Null `languages`: anything they pick. */
export type Cover = { languages: readonly string[] | null; organizationId: string };

const WORKS_HERE = { leftOn: null, stays: { some: { toDay: null } } } as const;

/** Where people work now: these places of one account, or everybody's. */
function listPlaces(db: TransactionClient, ids?: readonly string[]) {
  return everyCompanyDb(db).teamsPerson.findMany({
    select: {
      company: { select: { ownCourses: true } },
      groups: { select: { groupId: true }, take: 1, where: { group: { hasOwnCourses: true } } },
      organizationId: true,
      stays: { select: { fromDay: true, id: true }, where: { toDay: null } },
      userId: true,
      works: {
        select: { assignment: { select: { language: true } } },
        where: { assignment: { stoppedAt: null }, kind: "language" },
      },
    },
    where: { ...WORKS_HERE, userId: { not: null }, ...(ids && { id: { in: [...ids] } }) },
  });
}

type Place = Awaited<ReturnType<typeof listPlaces>>[number];

function toCover({ company, groups, organizationId, works }: Place): Cover | null {
  const learnsAnything =
    company.ownCourses === "everyone" || (company.ownCourses === "someGroups" && groups.length > 0);

  if (learnsAnything) {
    return { languages: null, organizationId };
  }

  const languages = works.flatMap(({ assignment }) => assignment.language ?? []);
  return languages.length > 0 ? { languages, organizationId } : null;
}

function byJoining({ stays: [a] }: Place, { stays: [b] }: Place): number {
  return (
    (a?.fromDay.getTime() ?? 0) - (b?.fromDay.getTime() ?? 0) ||
    (a?.id ?? "").localeCompare(b?.id ?? "")
  );
}

/** The ones whose company pays now, the first they joined first. */
async function listLiveCovers(
  db: TransactionClient,
  { now, places }: { now: Date; places: readonly Place[] },
): Promise<(Cover & Pick<Place, "userId">)[]> {
  const covers = places.toSorted(byJoining).flatMap((place) => {
    const cover = toCover(place);
    return cover ? [{ ...cover, userId: place.userId }] : [];
  });

  const companies = [...new Set(covers.map(({ organizationId }) => organizationId))];

  const live = await Promise.all(
    companies.map((organizationId) => hasLivePlan(organizationId, { db, now })),
  );

  const paying = new Set(companies.filter((_, index) => live[index]));
  return covers.filter(({ organizationId }) => paying.has(organizationId));
}

/**
 * The companies that pay for what this person learns alone, worked out each time and never saved: they work there,
 * its plan is live, and it lets them learn anything or gave them a language. The answer is for our own code: no
 * company is ever told who it covers, or what they picked.
 */
export async function findCovers(
  db: TransactionClient,
  { now, userId }: { now: Date; userId: string },
): Promise<Cover[]> {
  if (readAiPrice() === null) {
    return [];
  }

  // Nearly everybody works at none, and this read alone says so: a relation costs a statement even when it's empty.
  const mine = await everyCompanyDb(db).teamsPerson.findMany({
    select: { id: true },
    where: { ...WORKS_HERE, userId },
  });

  if (mine.length === 0) {
    return [];
  }

  const places = await listPlaces(
    db,
    mine.map(({ id }) => id),
  );

  const covers = await listLiveCovers(db, { now, places });
  return covers.map(({ languages, organizationId }) => ({ languages, organizationId }));
}

/** Everybody a company covers, by account, for a sweep that writes ahead for whoever has Plus. */
export async function listCoveredAccounts(
  db: TransactionClient,
  now: Date,
): Promise<Map<string, Cover[]>> {
  if (readAiPrice() === null) {
    return new Map();
  }

  const covers = await listLiveCovers(db, { now, places: await listPlaces(db) });
  return Map.groupBy(covers, ({ userId }) => userId ?? "");
}
