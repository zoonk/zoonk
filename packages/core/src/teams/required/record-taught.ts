import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { findLawCard } from "../../requirements/requirements";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsChange } from "../access/define-teams-capability";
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
import { getLawDates } from "./law-dates";
import { readPlacedCompany, toRequirementFacts } from "./law-facts";

const MAX_ROOM = 200;
const MAX_PLACE = 120;
const MAX_TEACHER = 200;

const placeSchema = z.string().trim().min(1).max(MAX_PLACE);

type Room = {
  db: PeopleDb;
  giverId: string;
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
  const people = await db.teamsPerson.findMany({
    select: { id: true, userId: true },
    where: { id: { in: [...personIds] } },
  });

  const nowOf = await db.findEarlier(people);
  const theirs = { personId: { in: [...personIds] }, trainingId };

  const records = {
    correctedBy: { none: {} },
    personId: { in: [...personIds, ...nowOf.keys()] },
    trainingId,
  };

  const [same, before, since] = await Promise.all([
    db.teamsWork.findMany({
      select: { personId: true },
      where: { ...theirs, OR: [{ doneOn: taughtOn }, { doneOn: { not: null }, taughtOn }] },
    }),
    // Their work goes a month after they leave, and its record stays.
    db.teamsProof.findMany({
      select: { personId: true },
      where: {
        ...records,
        OR: [{ doneOn: taughtOn }, { taughtOn }],
        personId: { in: [...nowOf.keys()] },
        source: { in: ["here", "inPerson"] },
      },
    }),
    db.teamsProof.findMany({
      select: { personId: true },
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
  return db.teamsWork.findMany({
    orderBy: { personId: "asc" },
    select: { id: true, personId: true },
    where: { doneOn: null, kind: "training", personId: { in: [...personIds] }, trainingId },
  });
}

/** Whoever wasn't given it, or already had it, gets a round now. */
async function openRound({ db, giverId, personIds, training }: Room): Promise<void> {
  const trainingId = training.id;

  const have = await findOpen(db, { personIds, trainingId });

  const given = new Set(have.map(({ personId }) => personId));
  const without = personIds.filter((id) => !given.has(id));

  if (without.length === 0) {
    return;
  }

  const company = await readPlacedCompany(db);
  const card = training.cardId ? findLawCard(training.cardId) : null;

  const assignment = await db.teamsAssignment.create({
    data: {
      everyMonths: card && getLawDates(card, toRequirementFacts(company)).everyMonths,
      givenById: giverId,
      kind: "training",
      trainingId,
      whoeverJoins: false,
    },
  });

  await db.teamsAssignmentTarget.createMany({
    data: without.map((personId) => ({ assignmentId: assignment.id, personId })),
  });

  await db.teamsWork.createMany({
    data: without.map((personId) => ({
      assignmentId: assignment.id,
      kind: "training" as const,
      personId,
      trainingId,
    })),
    skipDuplicates: true,
  });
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
  run: async ({ actor, db, now, tx }, { at, by, day, personIds, sheet, trainingId }) => {
    refuseThemselves(actor, personIds);

    const { organizationId } = actor;
    const ids = [...new Set(personIds)].toSorted();
    const taughtOn = new Date(day);

    const [company, here, training] = await Promise.all([
      readPlacedCompany(db),
      db.teamsPerson.count({ where: { id: { in: ids }, leftOn: null } }),
      db.teamsTraining.findFirst({
        include: { editions: { select: { id: true } } },
        where: { id: trainingId, state: "ready" },
      }),
    ]);

    const file = sheet ? toProofFile(organizationId, sheet) : null;

    if (!training || here < ids.length || (sheet && !file)) {
      return notThere();
    }

    const card = training.cardId ? findLawCard(training.cardId) : null;

    if (!takesClass({ law: card && { card, facts: toRequirementFacts(company) }, training })) {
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
    await openRound({ db, giverId: actor.personId, personIds: there, training });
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
      db.teamsWork.findMany({
        orderBy: { personId: "asc" },
        // An old row of whoever joined again counts for them now, their own included.
        where: { doneOn: null, id: { in: workIds }, kind: "training", person: { leftOn: null } },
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
