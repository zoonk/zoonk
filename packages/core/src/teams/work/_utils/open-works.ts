import "server-only";
import { type TransactionClient, foundRow } from "@zoonk/db";
import { latest } from "@zoonk/utils/calendar-day";
import { findLawCard } from "../../../requirements/requirements";
import { type SystemDb } from "../../access/system-db";
import { findSetAside } from "../../lessons/_utils/set-aside";
import { findPlaces } from "../../path/_utils/find-who";
import { getCompanyDay } from "../../required/_utils/today";
import { findLaw, toPersonReader, toPlace } from "../../required/law-reader";
import { findOurTrainings } from "../../required/our-trainings";
import { type WorkNeed, signatureSchema } from "../work-facts";
import { isFirstClass } from "./first-class";
import { type FinishedWork, isTaughtInPerson, listNeeds } from "./list-needs";

export const WITH_ITS_RULES = {
  with: {
    assignment: true,
    person: { with: { groups: { columns: { leads: true } } } },
    training: { with: { editions: true, policy: true, situation: true } },
  },
} as const;

function findOpenWorks(client: SystemDb, workIds: readonly string[]) {
  return client.query.teamsWorks.findMany({
    ...WITH_ITS_RULES,
    orderBy: { id: "asc" },
    where: { id: { in: [...workIds] } },
  });
}

type WorkWithRules = Awaited<ReturnType<typeof findOpenWorks>>[number];

export async function readOpenWorks(
  client: SystemDb,
  { now, tx, workIds }: { now: Date; tx: TransactionClient; workIds: readonly string[] },
) {
  return addTheirs(client, { now, tx, works: await findOpenWorks(client, workIds) });
}

/**
 * How far each person is, which only our own code reads. A lesson our checks set aside isn't theirs
 * to do. A test is, until it's written again or somebody at the company takes it out. */
export async function addTheirs(
  client: SystemDb,
  { now, tx, works }: { now: Date; tx: TransactionClient; works: readonly WorkWithRules[] },
) {
  const nowOf = await client.findEarlier(works.map(({ person }) => person));

  const [company, parts, proofs, places] = await Promise.all([
    client.query.teamsCompanies.findFirst().then(foundRow),
    client.query.teamsOwnParts.findMany({
      orderBy: { position: "asc" },
      where: { workId: { in: works.map(({ id }) => id) } },
    }),
    client.query.teamsProofs.findMany({
      columns: { doneOn: true, lawGroup: true, personId: true, trainingId: true },
      where: {
        correctedBy: false,
        personId: { in: [...works.map(({ personId }) => personId), ...nowOf.keys()] },
        trainingId: { in: works.flatMap(({ trainingId }) => trainingId ?? []) },
      },
    }),
    findPlaces(client, works),
  ]);

  const hasParts = new Set(parts.map(({ workId }) => workId));

  // Nobody began a course that isn't written, so only a law's that nobody opened yet is looked for.
  const unopened = works.flatMap(({ id, training }) =>
    training?.cardId && training.editions.length === 0 && !hasParts.has(id)
      ? [training.cardId]
      : [],
  );

  const ours = unopened.length > 0 ? await findOurTrainings(tx, unopened) : null;

  const setAside = await findSetAside(
    tx,
    parts.flatMap(({ doneAt, isCheck, lessonId }) => (doneAt || isCheck ? [] : [lessonId])),
  );

  /** Whoever says it's done in a first month may be another person for each. Either of two who meet says it. */
  const checkerOf = ({ assignment, id }: (typeof works)[number]) => {
    const place = places.get(id);

    if (!place) {
      return assignment.checkerId;
    }

    return place.given.row.thing.kind === "meet" ? null : (place.who?.id ?? null);
  };

  /** Nobody is paid for a lesson that was taken away before they took it. */
  const planOf = ({ doneOn, id, plannedMinutes }: (typeof works)[number]) => {
    const gone = parts
      .filter(({ doneAt, workId }) => !doneAt && workId === id)
      .reduce((sum, { lessonId }) => sum + (setAside.get(lessonId) ?? 0), 0);

    return doneOn || plannedMinutes === null ? plannedMinutes : Math.max(0, plannedMinutes - gone);
  };

  const cardOf = ({ training }: (typeof works)[number]) =>
    training?.cardId ? findLawCard(training.cardId) : null;

  const readerOf = (work: (typeof works)[number]) => {
    const law = findLaw(company, work.training);

    return law
      ? toPersonReader(law, {
          lawGroup: work.lawGroup ?? work.assignment.lawGroup,
          leads: work.lawGroup === null && work.person.groups.some(({ leads }) => leads),
          said: work.person.lawGroups,
        })
      : { place: toPlace(company) };
  };

  const groupOf = ({ assignment, lawGroup }: (typeof works)[number]) =>
    lawGroup ?? assignment.lawGroup;

  const recordsOf = (work: (typeof works)[number]) =>
    proofs.filter(({ personId }) => (nowOf.get(personId) ?? personId) === work.personId);

  const today = getCompanyDay(company, now);

  return works.map((work) => ({
    card: cardOf(work),
    channels: work.training?.situation?.channels ?? null,
    company,
    isFirstTime: isFirstClass(
      { doneOn: work.doneOn ?? today, lawGroup: groupOf(work), trainingId: work.trainingId },
      recordsOf(work),
    ),
    isWritten:
      !unopened.includes(work.training?.cardId ?? "") ||
      Boolean(ours?.has(work.training?.cardId ?? "")),
    lawGroup: groupOf(work),
    parts: parts.filter(
      ({ doneAt, lessonId, workId }) =>
        workId === work.id && (doneAt !== null || !setAside.has(lessonId)),
    ),
    reader: readerOf(work),
    /** All of theirs that stand, by which a class is their first or not. */
    records: recordsOf(work),
    today,
    work: {
      ...work,
      assignment: { ...work.assignment, checkerId: checkerOf(work) },
      plannedMinutes: planOf(work),
    },
  }));
}

export type OpenWork = Awaited<ReturnType<typeof readOpenWorks>>[number];

/**
 * A lesson, a practice, what the company wrote for them, a policy they signed, the day somebody taught it. A sheet signed by hand only says it
 * happened, so the day its photo came in is never one. Null while nothing of it happened.
 */
export function findLastDay({
  company,
  parts,
  work,
}: Pick<OpenWork, "company" | "parts" | "work">): Date | null {
  const toDay = (moment: Date) => getCompanyDay(company, moment);
  const { policy, words } = signatureSchema.safeParse(work.signature).data ?? {};

  const days = [
    ...parts.flatMap(({ doneAt }) => (doneAt ? [toDay(doneAt)] : [])),
    ...[policy, words].flatMap((read) => (read ? [new Date(read.on)] : [])),
    ...[work.practicedOn, work.taughtOn].flatMap((day) => day ?? []),
  ];

  return days.length > 0 ? latest(...days) : null;
}

export function listWorkNeeds(
  { card, channels, company, isFirstTime, isWritten, parts, reader, work }: OpenWork,
  { isTicked = false, saved = {} }: { isTicked?: boolean; saved?: Partial<FinishedWork> } = {},
): WorkNeed[] {
  return listNeeds({
    assignment: work.assignment,
    card,
    channels,
    company,
    hasEditions: Boolean(work.training?.editions.length),
    isFirstTime,
    isTicked,
    isWritten,
    parts,
    reader,
    training: work.training,
    work: { ...work, ...saved },
  });
}

export function isClassOnly({
  card,
  channels,
  company,
  isWritten,
  reader,
  work,
}: OpenWork): boolean {
  return isTaughtInPerson({
    card,
    channels,
    company,
    hasEditions: Boolean(work.training?.editions.length),
    isWritten,
    reader,
    training: work.training,
  });
}
