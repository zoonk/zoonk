import "server-only";
import { foundRow, matching, tables, type TransactionClient } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { findLawCard } from "../../requirements/requirements";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { toProofFile } from "../proof/proof-files";
import { lockPeople } from "../work/_utils/lock-people";
import { type FinishedAnswer, finishWork } from "../work/finish-work";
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
  taughtOn: Date;
  training: { cardId: string | null; id: string };
};

/**
 * Whoever wasn't given it, or already had it, gets a round now. Not whoever has it from that same day: it's
 * the same class, sent again because its answer got lost. They're held already, so two at once are one class too.
 */
async function openRound({ db, giverId, personIds, taughtOn, training }: Room): Promise<void> {
  const trainingId = training.id;

  const have = await db.query.teamsWorks.findMany({
    columns: { personId: true },
    where: {
      OR: [{ doneOn: { isNull: true } }, { taughtOn: { eq: taughtOn } }],
      kind: "training",
      personId: { in: [...personIds] },
      trainingId,
    },
  });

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
        everyMonths: card && getLawDates(card, toRequirementFacts(company)).everyMonths,
        givenById: giverId,
        kind: "training",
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
    personIds: z.array(uuidSchema()).min(1).max(MAX_ROOM),
    sheet: z.string().optional(),
    trainingId: uuidSchema(),
  }),
  name: "recordTaught",
  needs: "leads",
  output: z.object({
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
      db.$count(
        tables.teamsPeople,
        matching.teamsPeople({ id: { in: [...ids] }, leftOn: { isNull: true } }),
      ),
      db.query.teamsTrainings.findFirst({
        with: { editions: { columns: { id: true } } },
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

    if (taughtOn > getCompanyDay(company, now)) {
      return refuse("notYet");
    }

    await lockPeople(tx, { organizationId, personIds: ids });
    await openRound({ db, giverId: actor.personId, personIds: ids, taughtOn, training });

    const works = await db.query.teamsWorks.findMany({
      columns: { id: true, personId: true },
      orderBy: { personId: "asc" },
      where: { doneOn: { isNull: true }, kind: "training", personId: { in: [...ids] }, trainingId },
    });

    const signature = file && { sheet: { at: now.toISOString(), fileUrl: file } };

    const answers = await finishAll(tx, {
      facts: { taught: { at, by, on: taughtOn }, ...(signature && { signature }) },
      now,
      organizationId,
      workIds: works.map(({ id }) => id),
    });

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
      after: { at, by, day, hasSheet: Boolean(file), people: ids.length },
      before: null,
      output: { done: countDone(answers), left },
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

    const works = await db.query.teamsWorks.findMany({
      orderBy: { personId: "asc" },
      where: { doneOn: { isNull: true }, id: { in: [...workIds] }, kind: "training" },
    });

    const file = toProofFile(organizationId, sheet);

    if (works.length < new Set(workIds).size || !file) {
      return notThere();
    }

    refuseThemselves(
      actor,
      works.map(({ personId }) => personId),
    );

    const answers = await finishAll(tx, {
      facts: { signature: { sheet: { at: now.toISOString(), fileUrl: file } } },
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
