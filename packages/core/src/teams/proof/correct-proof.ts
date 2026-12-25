import { DbNull, type TeamsProof, type TransactionClient } from "@zoonk/db";
import { addMonths, earliest, latest, toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { createCertificateCode } from "../../certificates/_utils/certificate-code";
import { pickClause } from "../../requirements/applies-to";
import { findLawCard } from "../../requirements/requirements";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsChange } from "../access/define-teams-capability";
import { systemDb } from "../access/system-db";
import { notThere, refuse } from "../access/teams-answer";
import { getCompanyDay } from "../required/_utils/today";
import { readPlacedCompany, toRequirementFacts } from "../required/law-facts";
import { dropUnbegun } from "../work/_utils/drop-unbegun";
import { lockPeople, lockProof } from "../work/_utils/lock-people";
import { findLastDay, readOpenWorks } from "../work/_utils/open-works";
import { getKeepUntil } from "../work/_utils/write-proof";
import { giveMissing } from "../work/give-missing";

const MAX_TEXT = 200;
const textSchema = z.string().trim().min(1).max(MAX_TEXT);
const daySchema = z.iso.date();

function isSameDay(a: Date | null, b: Date | null): boolean {
  return Number(a) === Number(b);
}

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
    ? await readOpenWorks(systemDb(tx, organizationId), { now, workIds: [workId] })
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

/** An end date somebody typed stays, and a record is never kept for less than it was. */
async function moveDates(db: PeopleDb, { doneOn, proof }: { doneOn: Date; proof: TeamsProof }) {
  const [company, work] = await Promise.all([
    readPlacedCompany(db),
    proof.workId
      ? db.teamsWork.findFirst({
          include: { assignment: { select: { everyMonths: true } } },
          where: { id: proof.workId },
        })
      : null,
  ]);

  const card = proof.cardId ? findLawCard(proof.cardId) : null;
  const facts = toRequirementFacts(company);
  const byLaw = pickClause(card?.when.again ?? [], facts)?.months;

  const months = [byLaw, work?.assignment.everyMonths].filter((every) => typeof every === "number");
  const workOut = (day: Date) => (months.length > 0 ? addMonths(day, Math.min(...months)) : null);

  const validUntil = isSameDay(proof.validUntil, workOut(proof.doneOn))
    ? workOut(doneOn)
    : proof.validUntil;

  const kept = getKeepUntil({ card, doneOn, facts, until: validUntil });

  const keepUntil = proof.keepUntil && (!kept || kept < proof.keepUntil) ? proof.keepUntil : kept;
  const startedOn = proof.startedOn && earliest(proof.startedOn, doneOn);

  return { doneOn, keepUntil, startedOn, validUntil };
}

/** One from an earlier stay counts for the row they have now. */
async function findEveryRow(db: PeopleDb, id: string): Promise<string[]> {
  const people = await db.teamsPerson.findMany({ select: { userId: true }, where: { id } });
  const accounts = people.flatMap(({ userId }) => userId ?? []);
  const rows = await db.teamsPerson.findMany({ where: { userId: { in: accounts } } });
  return [...new Set([id, ...rows.map((row) => row.id)])];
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
        personName: textSchema.optional(),
        personNumber: textSchema.nullable().optional(),
        taughtAt: textSchema.optional(),
        taughtBy: textSchema.optional(),
        taughtOn: daySchema.optional(),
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
      db.teamsProof.findFirst({ where: { id: proofId } }),
      db.teamsProof.findFirst({ select: { id: true }, where: { correctsId: proofId } }),
      db.teamsCompany.findFirstOrThrow(),
    ]);

    if (!proof) {
      return notThere();
    }

    if (correction) {
      return refuse("alreadyCorrected");
    }

    const { createdAt: _, id: correctsId, organizationId: __, ...kept } = proof;
    const { doneOn: _doneOn, taughtOn: _taughtOn, ...said } = changes;
    const today = getCompanyDay(company, now);
    const day = await readDay(tx, { changes, now, proof, today });

    const dates = day && {
      ...(await moveDates(db, { doneOn: day.doneOn, proof })),
      taughtOn: day.taughtOn,
    };

    const made = await db.teamsProof.create({
      data: {
        ...kept,
        ...said,
        ...dates,
        code: createCertificateCode(),
        correctsId,
        lawFields: kept.lawFields ?? DbNull,
        signature: kept.signature ?? DbNull,
        why,
      },
    });

    if (day) {
      const personIds = await findEveryRow(db, proof.personId);
      await lockPeople(tx, { organizationId, personIds });

      if (proof.workId) {
        // The next round counts from the work's own day, which was told wrong with it.
        await db.teamsWork.updateMany({
          data: day,
          where: { doneOn: { not: null }, id: proof.workId },
        });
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
      personName: proof.personName,
      personNumber: proof.personNumber,
      taughtAt: proof.taughtAt,
      taughtBy: proof.taughtBy,
      taughtOn: proof.taughtOn && toIsoDay(proof.taughtOn),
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
