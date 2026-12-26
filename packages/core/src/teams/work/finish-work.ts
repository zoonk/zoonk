import "server-only";
import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { earliest } from "@zoonk/utils/calendar-day";
import { systemDb } from "../access/system-db";
import { getCompanyDay } from "../required/_utils/today";
import { findOurTrainings } from "../required/our-trainings";
import { isFirstClass } from "./_utils/first-class";
import { lockPeople, lockWork } from "./_utils/lock-people";
import { type OpenWork, findLastDay, listWorkNeeds, readOpenWorks } from "./_utils/open-works";
import { readFinished, writeProof } from "./_utils/write-proof";
import { giveMissing } from "./give-missing";
import { type WorkFacts, type WorkNeed, signatureSchema } from "./work-facts";

type InWork = { now: Date; organizationId: string; workId: string };

export type FinishedAnswer =
  | { proofId: string | null; status: "done" }
  | { status: "notFound" }
  | { status: "open"; waitsFor: WorkNeed[] };

type Work = NonNullable<Awaited<ReturnType<typeof readFinished>>>;

/** A test once passed stays passed. */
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

type TakenWork = Pick<Work, "assignment" | "kind" | "training">;

function getVersionToday({ assignment, kind, training }: TakenWork): number | null {
  return (kind === "news" ? assignment.newsVersion : training?.version) ?? null;
}

/**
 * A law's course the company took as it is has our version, which may be ahead of what the company told its
 * people.
 */
async function findVersionToTake(tx: TransactionClient, work: TakenWork): Promise<number | null> {
  const { cardId = null, editions = [] } = work.training ?? {};

  if (work.kind !== "training" || cardId === null || editions.length > 0) {
    return getVersionToday(work);
  }

  const ours = await findOurTrainings(tx, [cardId]);
  return ours.get(cardId)?.version ?? getVersionToday(work);
}

/**
 * The person before the work, in the order whatever gives to them holds them. A lesson's version and then its part
 * come after both.
 */
export async function holdWork(
  tx: TransactionClient,
  { organizationId, workId }: Pick<InWork, "organizationId" | "workId">,
): Promise<boolean> {
  const whose = await systemDb(tx, organizationId).query.teamsWorks.findFirst({
    columns: { personId: true },
    where: { id: workId },
  });

  if (!whose) {
    return false;
  }

  await lockPeople(tx, { organizationId, personIds: [whose.personId] });
  return lockWork(tx, { organizationId, workId });
}

export async function startWork(
  tx: TransactionClient,
  {
    language,
    now,
    organizationId,
    plannedMinutes,
    workId,
  }: InWork & { language: string | null; plannedMinutes: number | null },
): Promise<boolean> {
  const db = systemDb(tx, organizationId);

  if (!(await holdWork(tx, { organizationId, workId }))) {
    return false;
  }

  const [work, company] = await Promise.all([
    readFinished(db, workId),
    db.query.teamsCompanies.findFirst({ columns: { timeZone: true } }).then(foundRow),
  ]);

  if (!work || work.doneOn) {
    return false;
  }

  if (work.trainingVersion === null) {
    await db
      .update(tables.teamsWorks)
      .set({
        language,
        plannedMinutes,
        startedOn: work.startedOn ?? getCompanyDay(company, now),
        trainingVersion: await findVersionToTake(tx, work),
      })
      .where(eq(tables.teamsWorks.id, workId));
  }

  return true;
}

async function saveFinished(
  tx: TransactionClient,
  {
    now,
    organizationId,
    read,
    saved,
  }: { now: Date; organizationId: string; read: OpenWork; saved: ReturnType<typeof toColumns> },
): Promise<string | null> {
  const { card, channels, lawGroup, parts, reader, records, today, work } = read;
  const { id: workId, plannedMinutes, training } = work;
  const lastDay = findLastDay({ ...read, work: { ...work, ...saved } });
  const doneOn = (work.kind === "training" && lastDay) || today;
  const trainingVersion = work.trainingVersion ?? getVersionToday(work);
  const startedOn = earliest(saved.startedOn, doneOn);

  const finished = {
    ...saved,
    doneOn,
    plannedMinutes,
    recordedOn: today,
    startedOn,
    trainingVersion,
  };

  await systemDb(tx, organizationId)
    .update(tables.teamsWorks)
    .set(finished)
    .where(eq(tables.teamsWorks.id, workId));

  const proof =
    work.kind === "training"
      ? await writeProof(tx, {
          card,
          isFirstTime: isFirstClass({ doneOn, lawGroup, trainingId: work.trainingId }, records),
          organizationId,
          parts,
          reader,
          withoutPractice: channels !== null && !saved.practicedOn && !work.practicedOn,
          work: { ...work, ...finished },
        })
      : null;

  if (training && trainingVersion !== null && trainingVersion < training.version) {
    await giveMissing(tx, { now, organizationId, personIds: [work.personId] });
  }

  return proof?.id ?? null;
}

/**
 * The only writer of "done", for whatever kind of part ended. Under the work's lock it keeps what the part
 * says, and once nothing is missing it writes the day, the proof and what the finish leaves them owed.
 *
 * Asked again, or by two devices at once, it's done once. Asked with no facts, it looks again, such as after
 * practice was turned off.
 */
export async function finishWork(
  tx: TransactionClient,
  { facts = {}, ...asked }: InWork & { facts?: WorkFacts },
): Promise<FinishedAnswer> {
  const { now, organizationId, workId } = asked;

  const [read] = (await holdWork(tx, asked))
    ? await readOpenWorks(systemDb(tx, organizationId), { now, tx, workIds: [workId] })
    : [];

  if (!read) {
    return { status: "notFound" };
  }

  const db = systemDb(tx, organizationId);
  const { today, work } = read;

  if (work.doneOn) {
    const proof = await db.query.teamsProofs.findFirst({
      where: { correctsId: { isNull: true }, workId },
    });

    return { proofId: proof?.id ?? null, status: "done" };
  }

  const saved = toColumns({ facts, today, work });
  const waitsFor = listWorkNeeds(read, { isTicked: facts.ticked ?? false, saved });

  if (waitsFor.length === 0) {
    return {
      proofId: await saveFinished(tx, { now, organizationId, read, saved }),
      status: "done",
    };
  }

  if (Object.keys(facts).length > 0) {
    await db.update(tables.teamsWorks).set(saved).where(eq(tables.teamsWorks.id, workId));
  }

  return { status: "open", waitsFor };
}
