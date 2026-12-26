import "server-only";
import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { earliest } from "@zoonk/utils/calendar-day";
import { inTurn } from "../../_utils/in-turn";
import { matching } from "../access/matching";
import { type SystemDb, systemDb } from "../access/system-db";
import { getCompanyDay } from "../required/_utils/today";
import { findOurTrainings } from "../required/our-trainings";
import { isFirstClass } from "./_utils/first-class";
import { lockPeople, lockWorks } from "./_utils/lock-people";
import { type OpenWork, findLastDay, listWorkNeeds, readOpenWorks } from "./_utils/open-works";
import { readFinished, writeProofs } from "./_utils/write-proof";
import { giveMissing } from "./give-missing";
import { type WorkFacts, type WorkNeed, signatureSchema } from "./work-facts";

type InWork = { now: Date; organizationId: string; workId: string };
type InWorks = Omit<InWork, "workId"> & { workIds: readonly string[] };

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
    ...(taught && {
      jobTitle: taught.jobTitle ?? null,
      plannedMinutes: taught.minutes ?? work.plannedMinutes,
      taughtAt: taught.at,
      taughtBy: taught.by,
      taughtOn: taught.on,
      taughtQualification: taught.qualification ?? null,
    }),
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
 * The people before the works, in the order whatever gives to them holds them. A lesson's version and then its part
 * come after both. It answers whose each one is that's there.
 */
async function holdWorks(
  tx: TransactionClient,
  { organizationId, workIds }: { organizationId: string; workIds: readonly string[] },
): Promise<{ id: string; personId: string }[]> {
  const whose = await systemDb(tx, organizationId).query.teamsWorks.findMany({
    columns: { personId: true },
    where: { id: { in: [...workIds] } },
  });

  if (whose.length === 0) {
    return [];
  }

  const personIds = [...new Set(whose.map(({ personId }) => personId))];
  await lockPeople(tx, { organizationId, personIds });
  return lockWorks(tx, { organizationId, workIds });
}

export async function holdWork(
  tx: TransactionClient,
  { organizationId, workId }: Pick<InWork, "organizationId" | "workId">,
): Promise<boolean> {
  return (await holdWorks(tx, { organizationId, workIds: [workId] })).length > 0;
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

type Saved = ReturnType<typeof toColumns>;
type Looked = { read: OpenWork; saved: Saved; waitsFor: WorkNeed[] };

/** Everybody who finished together mostly has the same written, so it's one write for each that differs. */
async function saveWorks<Columns extends Partial<Saved>>(
  db: SystemDb,
  works: readonly { columns: Columns; id: string }[],
): Promise<void> {
  const together = Map.groupBy(works, ({ columns }) => JSON.stringify(columns));

  await inTurn(together.values(), async (same) => {
    const [first] = same;

    if (first) {
      await db
        .update(tables.teamsWorks)
        .set(first.columns)
        .where(matching.teamsWorks({ id: { in: same.map(({ id }) => id) } }));
    }
  });
}

function toFinished({ read, saved }: Looked) {
  const { today, work } = read;
  const lastDay = findLastDay({ ...read, work: { ...work, ...saved } });
  const doneOn = (work.kind === "training" && lastDay) || today;

  return {
    plannedMinutes: work.plannedMinutes,
    ...saved,
    doneOn,
    recordedOn: today,
    startedOn: earliest(saved.startedOn, doneOn),
    trainingVersion: work.trainingVersion ?? getVersionToday(work),
  };
}

/** Answers the proof of each work that has one. */
async function saveFinished(
  tx: TransactionClient,
  { now, organizationId, works }: Omit<InWork, "workId"> & { works: readonly Looked[] },
): Promise<ReadonlyMap<string | null, string>> {
  if (works.length === 0) {
    return new Map();
  }

  const finished = works.map((one) => ({ ...one, columns: toFinished(one) }));

  await saveWorks(
    systemDb(tx, organizationId),
    finished.map(({ columns, read }) => ({ columns, id: read.work.id })),
  );

  const proofs = await writeProofs(tx, {
    organizationId,
    proving: finished
      .filter(({ read }) => read.work.kind === "training")
      .map(({ columns, read, saved }) => {
        const { card, channels, lawGroup, parts, reader, records, work } = read;
        const { doneOn } = columns;

        return {
          card,
          isFirstTime: isFirstClass({ doneOn, lawGroup, trainingId: work.trainingId }, records),
          parts,
          reader,
          withoutPractice: channels !== null && !saved.practicedOn && !work.practicedOn,
          work: { ...work, ...columns },
        };
      }),
  });

  // What changed in the course since the version they took is theirs to hear of.
  const behind = finished.filter(
    ({ columns: { trainingVersion }, read: { work } }) =>
      work.training && trainingVersion !== null && trainingVersion < work.training.version,
  );

  await giveMissing(tx, {
    now,
    organizationId,
    personIds: behind.map(({ read }) => read.work.personId),
  });

  return new Map(proofs.map(({ id, workId }) => [workId, id]));
}

/** One of each person's at most, since the first of two is on their record when the second is read. */
async function finishTogether(
  tx: TransactionClient,
  { facts, now, organizationId, workIds }: InWorks & { facts: WorkFacts },
): Promise<(readonly [string, FinishedAnswer])[]> {
  const db = systemDb(tx, organizationId);
  const reads = await readOpenWorks(db, { now, tx, workIds });

  const before = reads.flatMap(({ work: { doneOn, id } }) => (doneOn ? [id] : []));

  const looked = reads
    .filter(({ work }) => !work.doneOn)
    .map((read) => {
      const saved = toColumns({ facts, today: read.today, work: read.work });
      const waitsFor = listWorkNeeds(read, { isTicked: facts.ticked ?? false, saved });
      return { read, saved, waitsFor };
    });

  const open = looked.filter(({ waitsFor }) => waitsFor.length > 0);
  const ready = looked.filter(({ waitsFor }) => waitsFor.length === 0);

  if (Object.keys(facts).length > 0) {
    await saveWorks(
      db,
      open.map(({ read, saved }) => ({ columns: saved, id: read.work.id })),
    );
  }

  const proofOf = await saveFinished(tx, { now, organizationId, works: ready });

  const earlier =
    before.length === 0
      ? []
      : await db.query.teamsProofs.findMany({
          columns: { id: true, workId: true },
          where: { correctsId: { isNull: true }, workId: { in: before } },
        });

  const earlierOf = new Map(earlier.map(({ id, workId }) => [workId, id]));

  return [
    ...before.map((id) => [id, { proofId: earlierOf.get(id) ?? null, status: "done" }] as const),
    ...ready.map(
      ({ read: { work } }) =>
        [work.id, { proofId: proofOf.get(work.id) ?? null, status: "done" }] as const,
    ),
    ...open.map(({ read: { work }, waitsFor }) => [work.id, { status: "open", waitsFor }] as const),
  ];
}

/**
 * The only writer of "done", for whatever kind of part ended. Under each work's lock it keeps what the part says, and
 * once nothing is missing it writes the day, the proof and what the finish leaves them owed. However many people were
 * in a room, it's one write for all of them. It answers in the order it was asked.
 *
 * Asked again, or by two devices at once, each is done once. Asked with no facts, it looks again, such as after
 * practice was turned off.
 */
export async function finishWorks(
  tx: TransactionClient,
  { facts = {}, workIds, ...asked }: InWorks & { facts?: WorkFacts },
): Promise<FinishedAnswer[]> {
  const held = await holdWorks(tx, { organizationId: asked.organizationId, workIds });
  const theirs = [...Map.groupBy(held, ({ personId }) => personId).values()];
  const turns = Math.max(0, ...theirs.map(({ length }) => length));
  const answers = new Map<string, FinishedAnswer>();

  await inTurn(Array.from({ length: turns }).keys(), async (turn) => {
    const ids = theirs.flatMap((works) => works[turn]?.id ?? []);
    const answered = await finishTogether(tx, { ...asked, facts, workIds: ids });
    answered.forEach(([id, answer]) => answers.set(id, answer));
  });

  return workIds.map((id) => answers.get(id) ?? { status: "notFound" });
}

export async function finishWork(
  tx: TransactionClient,
  { workId, ...asked }: InWork & { facts?: WorkFacts },
): Promise<FinishedAnswer> {
  const [answer] = await finishWorks(tx, { ...asked, workIds: [workId] });
  return answer ?? { status: "notFound" };
}
