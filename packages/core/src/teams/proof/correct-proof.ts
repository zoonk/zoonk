import { DbNull, type TeamsProof } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { createCertificateCode } from "../../certificates/_utils/certificate-code";
import { pickClause } from "../../requirements/applies-to";
import { findLawCard } from "../../requirements/requirements";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { lockCompany } from "../people/_utils/lock-company";
import { getCompanyDay, toIsoDay } from "../required/_utils/today";
import { toRequirementFacts } from "../required/law-facts";
import { addMonths } from "../work/_utils/days";
import { getKeepUntil } from "../work/_utils/write-proof";
import { giveMissing } from "../work/give-missing";

const MAX_TEXT = 200;
const textSchema = z.string().trim().min(1).max(MAX_TEXT);
const daySchema = z.iso.date();

function isSameDay(a: Date | null, b: Date | null): boolean {
  return Number(a) === Number(b);
}

/**
 * What follows from the day: until when it's good and how long it's kept. A day somebody typed for the first
 * stays, and a record is never kept for less than it was.
 */
async function moveDates(db: PeopleDb, { doneOn, proof }: { doneOn: Date; proof: TeamsProof }) {
  const [company, work] = await Promise.all([
    db.teamsCompany.findFirstOrThrow(),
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

  return { doneOn, keepUntil, taughtOn: proof.taughtOn && doneOn, validUntil };
}

/**
 * A record never changes. What was wrong in one is a new row that says why, and the old one stays behind it. What
 * the software measured itself (the version, the time, the mark, how they signed) isn't anybody's to correct.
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
    // The person may be off the list by now, so it's the company that's held: a record is corrected once.
    await lockCompany(tx, organizationId);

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
    const { doneOn: day, ...said } = changes;
    const doneOn = day ? new Date(day) : null;

    // The day of something done here is the server's own. Only what a person told us can have been told wrong.
    if (doneOn && (proof.source === "here" || doneOn > getCompanyDay(company, now))) {
      return refuse("notYours");
    }

    const dates = doneOn && (await moveDates(db, { doneOn, proof }));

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

    if (doneOn) {
      // The next round counts from the work's own day, which was told wrong with it.
      await db.teamsWork.updateMany({
        data: { doneOn, taughtOn: doneOn },
        where: { doneOn: { not: null }, id: proof.workId ?? proofId },
      });

      await giveMissing(tx, { now, organizationId, personIds: [proof.personId] });
    }

    const before = {
      doneOn: toIsoDay(proof.doneOn),
      personName: proof.personName,
      personNumber: proof.personNumber,
      taughtAt: proof.taughtAt,
      taughtBy: proof.taughtBy,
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
