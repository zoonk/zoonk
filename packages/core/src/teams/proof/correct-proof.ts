import { type TeamsProof, type TransactionClient, foundRow, tables } from "@zoonk/db";
import { addMonths, earliest, latest, monthsBetween, toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { createRandomCode } from "../../_utils/random-code";
import { CERTIFICATE_CODE_LENGTH } from "../../certificates/certificate-contract";
import { findRoundEnd, getClock } from "../../requirements/clocks";
import { findLawCard } from "../../requirements/requirements";
import { defineTeamsChange } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { type Reads } from "../access/open-door";
import { systemDb } from "../access/system-db";
import { notThere, refuse } from "../access/teams-answer";
import { findEveryRow } from "../people/_utils/every-row";
import { getCompanyDay } from "../required/_utils/today";
import { type PlacedCompany, findLaw, toPersonReader, toPlace } from "../required/law-reader";
import { dropUnbegun } from "../work/_utils/drop-unbegun";
import { getKeptFor } from "../work/_utils/kept-for";
import { lockPeople, lockProof } from "../work/_utils/lock-people";
import { findLastDay, readOpenWorks } from "../work/_utils/open-works";
import { giveMissing } from "../work/give-missing";

const MAX_TEXT = 200;
const textSchema = z.string().trim().min(1).max(MAX_TEXT);
const daySchema = z.iso.date();

type Changes = { doneOn?: string; taughtOn?: string };

/**
 * The last of the day in the room and of what they did here, which nobody can change. Their lessons go 30
 * days after they leave, and then the record itself says what's left of it.
 */
async function moveTaught(
  tx: TransactionClient,
  { now, proof, taughtOn }: { now: Date; proof: TeamsProof; taughtOn: Date },
): Promise<Date> {
  const { doneOn, organizationId, source, startedOn, workId } = proof;

  const [open] = workId
    ? await readOpenWorks(systemDb(tx, organizationId), { now, tx, workIds: [workId] })
    : [];

  const lastHere = open && findLastDay({ ...open, work: { ...open.work, taughtOn: null } });
  const isAfterIt = proof.taughtOn !== null && doneOn > proof.taughtOn;
  const others = isAfterIt ? doneOn : (lastHere ?? (source === "here" ? startedOn : null));
  return others ? latest(taughtOn, others) : taughtOn;
}

async function readDay(
  tx: TransactionClient,
  { changes, now, proof, today }: { changes: Changes; now: Date; proof: TeamsProof; today: Date },
): Promise<{ doneOn: Date; taughtOn: Date | null } | null> {
  const isOurs = proof.source === "here" || proof.source === "inPerson";
  const said = isOurs ? changes.taughtOn : changes.doneOn;
  const other = isOurs ? changes.doneOn : changes.taughtOn;
  const day = said ? new Date(said) : null;

  if (other || (day && (day > today || (isOurs && !proof.taughtOn)))) {
    return refuse("notYours");
  }

  if (!day) {
    return null;
  }

  return isOurs
    ? { doneOn: await moveTaught(tx, { now, proof, taughtOn: day }), taughtOn: day }
    : { doneOn: day, taughtOn: proof.taughtOn };
}

/** The law's own year, where the one it was good for ends on a day of everybody's. */
async function readRound(
  db: Reads<"teamsTrainings">,
  { company, proof }: { company: PlacedCompany; proof: TeamsProof },
): Promise<{ everyMonths: number | null; season: string | null } | null> {
  const training =
    proof.cardId && proof.trainingId
      ? await db.query.teamsTrainings.findFirst({ where: { id: proof.trainingId } })
      : null;

  const law = findLaw(company, training);

  return (
    law &&
    getClock(law.card, toPersonReader(law, { lawGroup: proof.lawGroup, leads: false, said: [] }))
  );
}

/** One we worked out is as many months from the right day as it was from the wrong one, or ends with the law's year. */
function moveEnd({
  doneOn,
  proof: { doneOn: before, isEndGiven, validUntil },
  round,
}: {
  doneOn: Date;
  proof: TeamsProof;
  round: Awaited<ReturnType<typeof readRound>>;
}): Date | null {
  if (!validUntil || isEndGiven) {
    return validUntil;
  }

  return round?.season && round.everyMonths
    ? findRoundEnd(doneOn, { months: round.everyMonths, season: round.season })
    : addMonths(doneOn, monthsBetween(before, validUntil));
}

/** A record is never kept for less than it was. */
async function moveDates(
  db: Reads<"teamsTrainings">,
  { company, doneOn, proof }: { company: PlacedCompany; doneOn: Date; proof: TeamsProof },
) {
  const validUntil = moveEnd({ doneOn, proof, round: await readRound(db, { company, proof }) });

  if (validUntil && validUntil < doneOn) {
    return refuse("afterItsEnd");
  }

  const card = proof.cardId ? findLawCard(proof.cardId) : null;
  const { until: kept } = getKeptFor({ card, doneOn, place: toPlace(company), validUntil });

  const keepUntil = proof.keepUntil && (!kept || kept < proof.keepUntil) ? proof.keepUntil : kept;
  // A class starts and ends the day it was. What they did here started on a day nobody typed.
  const startedOn =
    proof.source === "inPerson" ? doneOn : proof.startedOn && earliest(proof.startedOn, doneOn);

  return { doneOn, keepUntil, startedOn, validUntil };
}

/**
 * A record never changes. What was wrong in one is a new row that says why, and the old one stays behind it. What
 * the software measured itself (the version, the time, the mark, how they signed) isn't anybody's to correct. A day
 * somebody typed is: when it was taught in a room, or when a training from elsewhere was done.
 */
export const correctProof = defineTeamsChange({
  input: z.strictObject({
    changes: z
      .strictObject({
        doneOn: daySchema.optional(),
        jobTitle: textSchema.optional(),
        personName: textSchema.optional(),
        personNumber: textSchema.nullable().optional(),
        plannedMinutes: z.int().min(1).optional(),
        taughtAt: textSchema.optional(),
        taughtBy: textSchema.optional(),
        taughtOn: daySchema.optional(),
        taughtQualification: textSchema.optional(),
      })
      .refine((changes) => Object.keys(changes).length > 0),
    proofId: uuidSchema(),
    why: textSchema,
  }),
  name: "correctProof",
  needs: "runs",
  output: z.object({ code: z.string(), id: uuidSchema() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { changes, proofId, why }) => {
    const { organizationId } = actor;
    await lockProof(tx, { organizationId, proofId });

    const [proof, correction, company] = await Promise.all([
      db.query.teamsProofs.findFirst({ where: { id: proofId } }),
      db.query.teamsProofs.findFirst({ columns: { id: true }, where: { correctsId: proofId } }),
      db.query.teamsCompanies.findFirst().then(foundRow),
    ]);

    if (!proof) {
      return notThere();
    }

    if (correction) {
      return refuse("alreadyCorrected");
    }

    // The hours are the course's own wherever its lessons are on a screen.
    if (changes.plannedMinutes && proof.source !== "inPerson") {
      return refuse("notYours");
    }

    const { createdAt: _, id: correctsId, organizationId: __, ...kept } = proof;
    const { doneOn: _doneOn, taughtOn: _taughtOn, ...said } = changes;
    const today = getCompanyDay(company, now);
    const day = await readDay(tx, { changes, now, proof, today });

    const dates = day && {
      ...(await moveDates(db, { company, doneOn: day.doneOn, proof })),
      taughtOn: day.taughtOn,
    };

    const made = foundRow(
      await db
        .insert(tables.teamsProofs)
        .values({
          ...kept,
          ...said,
          ...dates,
          code: createRandomCode(CERTIFICATE_CODE_LENGTH),
          correctsId,
          lawFields: kept.lawFields ?? null,
          signature: kept.signature ?? null,
          why,
        })
        .returning(),
    );

    if (dates) {
      const personIds = await findEveryRow(db, [proof.personId]);
      await lockPeople(tx, { organizationId, personIds });

      if (proof.workId) {
        const { doneOn, startedOn, taughtOn } = dates;

        // The next round counts from the work's own day, which was told wrong with it.
        await db
          .update(tables.teamsWorks)
          .set({ doneOn, startedOn, taughtOn })
          .where(matching.teamsWorks({ doneOn: { isNotNull: true }, id: proof.workId }));
      }

      if (proof.trainingId) {
        // The next round may be there already, by the wrong day.
        await dropUnbegun(systemDb(tx, organizationId), {
          personIds,
          trainingId: proof.trainingId,
        });
      }

      await giveMissing(tx, { now, organizationId, personIds });
    }

    const before = {
      doneOn: toIsoDay(proof.doneOn),
      jobTitle: proof.jobTitle,
      personName: proof.personName,
      personNumber: proof.personNumber,
      plannedMinutes: proof.plannedMinutes,
      taughtAt: proof.taughtAt,
      taughtBy: proof.taughtBy,
      taughtOn: proof.taughtOn && toIsoDay(proof.taughtOn),
      taughtQualification: proof.taughtQualification,
    };

    return {
      aboutId: proof.personId,
      after: { ...before, ...changes, why },
      before,
      output: { code: made.code, id: made.id },
    };
  },
  tool: false,
});
