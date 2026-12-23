import "server-only";
import { type TeamsCompany, type TeamsPerson, type TransactionClient } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { findLawCard } from "../../requirements/requirements";
import { systemDb } from "../access/system-db";
import { toPersonFacts } from "../required/law-facts";
import { listNeeds } from "./_utils/list-needs";
import { lockPeople, lockWork } from "./_utils/lock-people";
import { readFinished, writeProof } from "./_utils/write-proof";
import { giveMissing } from "./give-missing";
import { type WorkFacts, type WorkNeed, signatureSchema } from "./work-facts";

type InWork = { now: Date; organizationId: string; workId: string };

export type FinishedAnswer =
  | { proofId: string | null; status: "done" }
  | { status: "notFound" }
  | { status: "open"; waitsFor: WorkNeed[] };

type Work = NonNullable<Awaited<ReturnType<typeof readFinished>>>;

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

/** What a part said, as the work keeps it. A test once passed stays passed. */
function toColumns({ facts, today, work }: { facts: WorkFacts; today: Date; work: Work }) {
  const { check, confirmedById, practiced, signature, taught } = facts;
  const signed = signatureSchema.safeParse(work.signature).data;

  return {
    ...(check && work.result !== "passed" && { result: toResult(check) }),
    ...(confirmedById && { confirmedById }),
    ...(practiced && { practicedOn: work.practicedOn ?? today }),
    ...(signature && { signature: { ...signed, ...signature } }),
    ...(taught && { taughtAt: taught.at, taughtBy: taught.by, taughtOn: taught.on }),
    startedOn: work.startedOn ?? today,
  };
}

function toResult({ passed }: { passed: boolean }) {
  return passed ? ("passed" as const) : ("notYet" as const);
}

/** Fixes the version and the language somebody takes, at their first answer or second screen. */
export async function startWork(
  tx: TransactionClient,
  {
    language,
    now,
    organizationId,
    plannedMinutes,
    workId,
  }: InWork & {
    language: string | null;
    /** What the lessons take, the same for everybody. */
    plannedMinutes: number | null;
  },
): Promise<boolean> {
  const db = systemDb(tx, organizationId);

  if (!(await lockWork(tx, { organizationId, workId }))) {
    return false;
  }

  const [work, company] = await Promise.all([
    readFinished(db, workId),
    db.teamsCompany.findFirstOrThrow({ select: { timeZone: true } }),
  ]);

  if (!work || work.doneOn) {
    return false;
  }

  if (work.trainingVersion === null) {
    await db.teamsWork.updateMany({
      data: {
        language,
        plannedMinutes,
        startedOn: work.startedOn ?? getPersonDay({ company, now, person: work.person }),
        trainingVersion: work.assignment.newsVersion ?? work.training?.version,
      },
      where: { id: workId },
    });
  }

  return true;
}

async function readForFinish(tx: TransactionClient, { now, organizationId, workId }: InWork) {
  const db = systemDb(tx, organizationId);

  const [work, company, parts] = await Promise.all([
    readFinished(db, workId),
    db.teamsCompany.findFirstOrThrow(),
    db.teamsOwnPart.findMany({ orderBy: { position: "asc" }, where: { workId } }),
  ]);

  const earlier =
    work?.trainingId &&
    (await db.teamsProof.findFirst({
      select: { id: true },
      where: { personId: work.personId, trainingId: work.trainingId, workId: { not: workId } },
    }));

  return (
    work && {
      card: work.training?.cardId ? findLawCard(work.training.cardId) : null,
      channels: work.training?.situation?.channels ?? null,
      company,
      facts: toPersonFacts(company, { leads: work.person.groups.some(({ leads }) => leads) }),
      isFirstTime: !earlier,
      parts,
      today: getPersonDay({ company, now, person: work.person }),
      work,
    }
  );
}

type Read = NonNullable<Awaited<ReturnType<typeof readForFinish>>>;

/** Nothing is missing: the day, the version they took, the proof, and what changed since they started. */
async function saveFinished(
  tx: TransactionClient,
  {
    now,
    organizationId,
    read: { card, channels, facts, isFirstTime, parts, today, work },
    saved,
  }: { now: Date; organizationId: string; read: Read; saved: ReturnType<typeof toColumns> },
): Promise<string | null> {
  const { assignment, id: workId, training } = work;
  const started = work.trainingVersion ?? assignment.newsVersion;
  const trainingVersion = started ?? training?.version ?? null;
  const finished = { ...saved, doneOn: today, trainingVersion };

  await systemDb(tx, organizationId).teamsWork.updateMany({
    data: finished,
    where: { id: workId },
  });

  const proof =
    work.kind === "training"
      ? await writeProof(tx, {
          card,
          facts,
          isFirstTime,
          organizationId,
          parts,
          withoutPractice: channels !== null && !saved.practicedOn && !work.practicedOn,
          work: { ...work, ...finished },
        })
      : null;

  if (training && trainingVersion !== null && trainingVersion < training.version) {
    await giveMissing(tx, { now, organizationId, personIds: [work.personId] });
  }

  return proof?.id ?? null;
}

/** The person before the work, in the order whatever gives to them holds them. */
async function holdWork(
  tx: TransactionClient,
  { organizationId, workId }: InWork,
): Promise<boolean> {
  const whose = await systemDb(tx, organizationId).teamsWork.findFirst({
    select: { personId: true },
    where: { id: workId },
  });

  if (!whose) {
    return false;
  }

  await lockPeople(tx, { organizationId, personIds: [whose.personId] });
  return lockWork(tx, { organizationId, workId });
}

/**
 * The only writer of "done", for whatever kind of part ended: a lesson, a check, a practice, a signature, a day
 * taught in person, a task somebody confirmed. Under the work's lock it keeps what the part says, and once
 * nothing is missing it writes the day, the proof and what the finish leaves them owed.
 *
 * Asked again, or by two devices at once, it's done once. Asked with no facts, it looks again, such as after
 * practice was turned off.
 */
export async function finishWork(
  tx: TransactionClient,
  { facts = {}, ...asked }: InWork & { facts?: WorkFacts },
): Promise<FinishedAnswer> {
  const { now, organizationId, workId } = asked;
  const read = (await holdWork(tx, asked)) ? await readForFinish(tx, asked) : null;

  if (!read) {
    return { status: "notFound" };
  }

  const db = systemDb(tx, organizationId);
  const { card, channels, company, isFirstTime, parts, today, work } = read;

  if (work.doneOn) {
    const proof = await db.teamsProof.findFirst({ where: { correctsId: null, workId } });
    return { proofId: proof?.id ?? null, status: "done" };
  }

  const saved = toColumns({ facts, today, work });

  const waitsFor = listNeeds({
    assignment: work.assignment,
    card,
    channels,
    company,
    facts: read.facts,
    hasEditions: Boolean(work.training?.editions.length),
    isFirstTime,
    isTicked: facts.ticked ?? false,
    parts,
    training: work.training,
    work: { ...work, ...saved },
  });

  if (waitsFor.length === 0) {
    return {
      proofId: await saveFinished(tx, { now, organizationId, read, saved }),
      status: "done",
    };
  }

  if (Object.keys(facts).length > 0) {
    await db.teamsWork.updateMany({ data: saved, where: { id: workId } });
  }

  return { status: "open", waitsFor };
}
