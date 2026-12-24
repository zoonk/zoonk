import "server-only";
import { type TeamsCompany, type TeamsPerson, type prisma } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { findLawCard } from "../../../requirements/requirements";
import { type SystemDb } from "../../access/system-db";
import { findPlaces } from "../../path/_utils/find-who";
import { readPlacedCompany, toPersonFacts } from "../../required/law-facts";
import { type WorkNeed, signatureSchema } from "../work-facts";
import { latest } from "./days";
import { type FinishedWork, listNeeds } from "./list-needs";

/** The day it is where the person works, which is the one a certificate prints. */
export function getPersonDay({
  company,
  now,
  person,
}: {
  company: Pick<TeamsCompany, "timeZone">;
  now: Date;
  person: Pick<TeamsPerson, "timeZone">;
}): Date {
  return getDateInTimeZone({ date: now, timeZone: person.timeZone ?? company.timeZone });
}

/** What the company keeps of a work that says if it's over. */
export const WITH_ITS_RULES = {
  assignment: true,
  person: { include: { groups: { select: { leads: true } } } },
  training: { include: { editions: true, policy: true, situation: true } },
} as const;

type WorkWithRules = Awaited<
  ReturnType<typeof prisma.teamsWork.findMany<{ include: typeof WITH_ITS_RULES }>>
>[number];

/** Works with everything that decides if they're over. */
export async function readOpenWorks(
  db: SystemDb,
  { now, workIds }: { now: Date; workIds: readonly string[] },
) {
  const works = await db.teamsWork.findMany({
    include: WITH_ITS_RULES,
    orderBy: { id: "asc" },
    where: { id: { in: [...workIds] } },
  });

  return addTheirs(db, { now, works });
}

/** The same, for works already read: how far each person is, which only our own code reads. */
export async function addTheirs(
  db: SystemDb,
  { now, works }: { now: Date; works: readonly WorkWithRules[] },
) {
  const [company, parts, proofs, places] = await Promise.all([
    readPlacedCompany(db),
    db.teamsOwnPart.findMany({
      orderBy: { position: "asc" },
      where: { workId: { in: works.map(({ id }) => id) } },
    }),
    db.teamsProof.findMany({
      select: { personId: true, trainingId: true, workId: true },
      where: {
        personId: { in: works.map(({ personId }) => personId) },
        trainingId: { in: works.flatMap(({ trainingId }) => trainingId ?? []) },
      },
    }),
    findPlaces(db, works),
  ]);

  /** Whoever says it's done in a first month may be another person for each. Either of two who meet says it. */
  const checkerOf = ({ assignment, id }: (typeof works)[number]) => {
    const place = places.get(id);

    if (!place) {
      return assignment.checkerId;
    }

    return place.given.row.thing.kind === "meet" ? null : (place.who?.id ?? null);
  };

  return works.map((work) => ({
    card: work.training?.cardId ? findLawCard(work.training.cardId) : null,
    channels: work.training?.situation?.channels ?? null,
    company,
    facts: toPersonFacts(company, { leads: work.person.groups.some(({ leads }) => leads) }),
    isFirstTime: !proofs.some(
      ({ personId, trainingId, workId }) =>
        personId === work.personId && trainingId === work.trainingId && workId !== work.id,
    ),
    parts: parts.filter(({ workId }) => workId === work.id),
    today: getPersonDay({ company, now, person: work.person }),
    work: { ...work, assignment: { ...work.assignment, checkerId: checkerOf(work) } },
  }));
}

export type OpenWork = Awaited<ReturnType<typeof readOpenWorks>>[number];

/**
 * The day the last part of a course happened, where the person works: a lesson, a practice, a policy they signed, the
 * day somebody taught it. A sheet signed by hand only says it did, so the day its photo came in is never one. Null
 * while nothing of it happened.
 */
export function findLastDay({
  company,
  parts,
  work,
}: Pick<OpenWork, "company" | "parts" | "work">): Date | null {
  const toDay = (now: Date) => getPersonDay({ company, now, person: work.person });
  const signed = signatureSchema.safeParse(work.signature).data?.policy;

  const days = [
    ...parts.flatMap(({ doneAt }) => (doneAt ? [toDay(doneAt)] : [])),
    ...(signed ? [toDay(new Date(signed.at))] : []),
    ...[work.practicedOn, work.taughtOn].flatMap((day) => day ?? []),
  ];

  return days.length > 0 ? latest(...days) : null;
}

/** What one of them still waits for, with what a part that just ended says of it. */
export function listWorkNeeds(
  { card, channels, company, facts, isFirstTime, parts, work }: OpenWork,
  { isTicked = false, saved = {} }: { isTicked?: boolean; saved?: Partial<FinishedWork> } = {},
): WorkNeed[] {
  return listNeeds({
    assignment: work.assignment,
    card,
    channels,
    company,
    facts,
    hasEditions: Boolean(work.training?.editions.length),
    isFirstTime,
    isTicked,
    parts,
    training: work.training,
    work: { ...work, ...saved },
  });
}
