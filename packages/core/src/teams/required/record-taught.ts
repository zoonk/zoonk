import "server-only";
import { type Filter, type TransactionClient, foundRow, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getClock } from "../../requirements/clocks";
import { findLawCard } from "../../requirements/requirements";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsChange } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { notThere, refuse } from "../access/teams-answer";
import { readToday } from "../people/_utils/read-today";
import { toProofFile } from "../proof/proof-files";
import { dropUnbegun } from "../work/_utils/drop-unbegun";
import { lockPeople } from "../work/_utils/lock-people";
import { type FinishedAnswer, finishWork } from "../work/finish-work";
import { giveMissing } from "../work/give-missing";
import { type WorkFacts } from "../work/work-facts";
import { takesClass } from "./_utils/takes-class";
import { refuseThemselves } from "./_utils/themselves";
import { getCompanyDay } from "./_utils/today";
import { WHATS_LEFT, toWhatsLeft } from "./_utils/whats-left";
import { readPlacedCompany, toPersonFacts, toRequirementFacts } from "./law-facts";
import { findOurTrainings } from "./our-trainings";

const MAX_ROOM = 200;
const MAX_PLACE = 120;
const MAX_TEACHER = 200;

const placeSchema = z.string().trim().min(1).max(MAX_PLACE);

type Room = {
  db: PeopleDb;
  giverId: string;
  lawGroup: string | null;
  personIds: readonly string[];
  training: { cardId: string | null; id: string };
};

/**
 * `once`: without whoever has it from that same day, since it's the same class, sent again because its answer got
 * lost. They're held already, so two at once are one class too. `later`: whoever took it since, so what they have
 * to do now is another time.
 */
async function sortWhoWasThere(
  db: PeopleDb,
  {
    personIds,
    taughtOn,
    trainingId,
  }: { personIds: readonly string[]; taughtOn: Date; trainingId: string },
): Promise<{ later: string[]; once: string[] }> {
  const people = await db.query.teamsPeople.findMany({
    columns: { id: true, userId: true },
    where: { id: { in: [...personIds] } },
  });

  const nowOf = await db.findEarlier(people);
  const theirs = { personId: { in: [...personIds] }, trainingId } satisfies Filter<"teamsWorks">;

  const records = {
    correctedBy: false,
    personId: { in: [...personIds, ...nowOf.keys()] },
    trainingId,
  } satisfies Filter<"teamsProofs">;

  const [same, before, since] = await Promise.all([
    db.query.teamsWorks.findMany({
      columns: { personId: true },
      where: {
        ...theirs,
        OR: [
          { doneOn: { eq: taughtOn } },
          { doneOn: { isNotNull: true }, taughtOn: { eq: taughtOn } },
        ],
      },
    }),
    // Their work goes a month after they leave, and its record stays.
    db.query.teamsProofs.findMany({
      columns: { personId: true },
      where: {
        ...records,
        OR: [{ doneOn: { eq: taughtOn } }, { taughtOn: { eq: taughtOn } }],
        personId: { in: [...nowOf.keys()] },
        source: { in: ["here", "inPerson"] },
      },
    }),
    db.query.teamsProofs.findMany({
      columns: { personId: true },
      where: { ...records, doneOn: { gt: taughtOn } },
    }),
  ]);

  const toNow = ({ personId }: { personId: string }) => nowOf.get(personId) ?? personId;
  const has = new Set([...same, ...before].map((row) => toNow(row)));
  const tookSince = new Set(since.map((row) => toNow(row)));
  const once = personIds.filter((id) => !has.has(id));
  return { later: once.filter((id) => tookSince.has(id)), once };
}

function findOpen(
  db: PeopleDb,
  { personIds, trainingId }: { personIds: readonly string[]; trainingId: string },
): Promise<{ id: string; personId: string }[]> {
  return db.query.teamsWorks.findMany({
    columns: { id: true, personId: true },
    orderBy: { personId: "asc" },
    where: {
      doneOn: { isNull: true },
      kind: "training",
      personId: { in: [...personIds] },
      trainingId,
    },
  });
}

/** Whoever wasn't given it, or already had it, gets a round now. */
async function openRound({ db, giverId, lawGroup, personIds, training }: Room): Promise<void> {
  const trainingId = training.id;

  const have = await findOpen(db, { personIds, trainingId });

  const given = new Set(have.map(({ personId }) => personId));
  const without = personIds.filter((id) => !given.has(id));

  if (without.length === 0) {
    return;
  }

  const company = await readPlacedCompany(db);
  const card = training.cardId ? findLawCard(training.cardId) : null;

  const assignment = foundRow(
    await db
      .insert(tables.teamsAssignments)
      .values({
        everyMonths:
          card &&
          getClock(card, toPersonFacts(company, { card, lawGroup, leads: false })).everyMonths,
        givenById: giverId,
        kind: "training",
        lawGroup,
        trainingId,
        whoeverJoins: false,
      })
      .returning(),
  );

  if (without.length > 0) {
    await db
      .insert(tables.teamsAssignmentTargets)
      .values(without.map((personId) => ({ assignmentId: assignment.id, personId })));
  }

  if (without.length > 0) {
    await db
      .insert(tables.teamsWorks)
      .values(
        without.map((personId) => ({
          assignmentId: assignment.id,
          kind: "training",
          personId,
          trainingId,
        })),
      )
      .onConflictDoNothing();
  }
}

/** One after another: each holds its person, and two rooms recorded at once would wait on each other. */
function finishAll(
  tx: TransactionClient,
  {
    facts,
    now,
    organizationId,
    workIds,
  }: { facts: WorkFacts; now: Date; organizationId: string; workIds: readonly string[] },
): Promise<FinishedAnswer[]> {
  return workIds.reduce<Promise<FinishedAnswer[]>>(
    async (earlier, workId) => [
      ...(await earlier),
      await finishWork(tx, { facts, now, organizationId, workId }),
    ],
    Promise.resolve([]),
  );
}

function countDone(answers: readonly FinishedAnswer[]): number {
  return answers.filter(({ status }) => status === "done").length;
}

export const recordTaught = defineTeamsChange({
  input: z.strictObject({
    at: placeSchema,
    by: z.string().trim().min(1).max(MAX_TEACHER),
    day: z.iso.date(),
    /** Which of the people a law names they are. Whoever was given it already is who that said. */
    lawGroup: z.string().optional(),
    personIds: z.array(uuidSchema()).min(1).max(MAX_ROOM),
    sheet: z.string().optional(),
    trainingId: uuidSchema(),
  }),
  name: "recordTaught",
  needs: "leads",
  output: z.object({
    /** Whoever took it since that day and began the next time: an older class can't be that one. */
    began: z.array(uuidSchema()),
    done: z.int().nonnegative(),
    left: z.array(z.object({ personId: uuidSchema(), what: z.enum(WHATS_LEFT) })),
  }),
  reach: "people",
  run: async (
    { actor, db, now, tx },
    { at, by, day, lawGroup = null, personIds, sheet, trainingId },
  ) => {
    refuseThemselves(actor, personIds);

    const { organizationId } = actor;
    const ids = [...new Set(personIds)].toSorted();
    const taughtOn = new Date(day);

    const [company, here, training, ours] = await Promise.all([
      readPlacedCompany(db),
      db.$count(
        tables.teamsPeople,
        matching.teamsPeople({ id: { in: [...ids] }, leftOn: { isNull: true } }),
      ),
      db.query.teamsTrainings.findFirst({
        where: { id: trainingId, state: "ready" },
        with: { editions: { columns: { id: true } } },
      }),
      findOurTrainings(tx),
    ]);

    const file = sheet ? toProofFile(organizationId, sheet) : null;

    if (!training || here < ids.length || (sheet && !file)) {
      return notThere();
    }

    const card = training.cardId ? findLawCard(training.cardId) : null;

    if (lawGroup !== null && !card?.groups.some(({ id }) => id === lawGroup)) {
      return notThere();
    }

    if (
      !takesClass({ law: card && { card, facts: toRequirementFacts(company), ours }, training })
    ) {
      return refuse("notInRoom");
    }

    const today = getCompanyDay(company, now);

    if (taughtOn > today) {
      return refuse("notYet");
    }

    await lockPeople(tx, { organizationId, personIds: ids });
    const { later, once } = await sortWhoWasThere(db, { personIds: ids, taughtOn, trainingId });
    await dropUnbegun(db, { personIds: later, trainingId });
    const began = await findOpen(db, { personIds: later, trainingId });
    const nextTime = new Set(began.map(({ personId }) => personId));
    const there = once.filter((id) => !nextTime.has(id));
    await openRound({ db, giverId: actor.personId, lawGroup, personIds: there, training });
    const works = await findOpen(db, { personIds: there, trainingId });

    const signature = file && { sheet: { cameOn: toIsoDay(today), fileUrl: file } };

    const answers = await finishAll(tx, {
      facts: { taught: { at, by, on: taughtOn }, ...(signature && { signature }) },
      now,
      organizationId,
      workIds: works.map(({ id }) => id),
    });

    // Next time's was set aside for a moment, and it's there again by its own day.
    await giveMissing(tx, { now, organizationId, personIds: later });

    const left = works.flatMap(({ personId }, index) => {
      const answer = answers[index];

      const what =
        answer?.status === "open"
          ? toWhatsLeft(answer.waitsFor, { isLaw: card !== null, wasTaught: true })
          : null;

      return what ? [{ personId, what }] : [];
    });

    return {
      aboutId: trainingId,
      after: { at, by, day, hasSheet: Boolean(file), people: works.length },
      before: null,
      isRepeat: works.length === 0,
      output: { began: [...nextTime], done: countDone(answers), left },
    };
  },
  tool: false,
});

export const addSignedSheet = defineTeamsChange({
  input: z.strictObject({ sheet: z.string(), workIds: z.array(uuidSchema()).min(1).max(MAX_ROOM) }),
  name: "addSignedSheet",
  needs: "leads",
  output: z.object({ done: z.int().nonnegative(), open: z.int().nonnegative() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { sheet, workIds }) => {
    const { organizationId } = actor;

    const [{ today }, works] = await Promise.all([
      readToday(db, now),
      db.query.teamsWorks.findMany({
        orderBy: { personId: "asc" },
        where: {
          doneOn: { isNull: true },
          id: { in: [...workIds] },
          kind: "training",
          person: { leftOn: { isNull: true } },
        },
      }),
    ]);

    const file = toProofFile(organizationId, sheet);

    if (works.length < new Set(workIds).size || !file) {
      return notThere();
    }

    refuseThemselves(
      actor,
      works.map(({ personId }) => personId),
    );

    const answers = await finishAll(tx, {
      facts: { signature: { sheet: { cameOn: toIsoDay(today), fileUrl: file } } },
      now,
      organizationId,
      workIds: works.map(({ id }) => id),
    });

    const done = countDone(answers);

    return {
      aboutId: works[0]?.trainingId ?? null,
      after: { people: works.length, sheet: true },
      before: { sheet: false },
      output: { done, open: answers.length - done },
    };
  },
  tool: false,
});
