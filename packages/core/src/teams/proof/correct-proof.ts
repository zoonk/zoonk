import { DbNull } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { createCertificateCode } from "../../certificates/_utils/certificate-code";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { toIsoDay } from "../required/_utils/today";

const MAX_TEXT = 200;
const textSchema = z.string().trim().min(1).max(MAX_TEXT);
const daySchema = z.iso.date();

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
  run: async ({ db, now }, { changes, proofId, why }) => {
    const proof = await db.teamsProof.findFirst({
      include: { correctedBy: { select: { id: true } } },
      where: { id: proofId },
    });

    if (!proof) {
      return notThere();
    }

    const { correctedBy, createdAt: _, id: correctsId, organizationId: __, ...kept } = proof;

    if (correctedBy.length > 0) {
      return refuse("alreadyCorrected");
    }

    const { doneOn, ...said } = changes;

    // The day of something done here is the server's own. Only what a person told us can have been told wrong.
    if (doneOn && (proof.source === "here" || new Date(doneOn) > now)) {
      return refuse("notYours");
    }

    const made = await db.teamsProof.create({
      data: {
        ...kept,
        ...said,
        code: createCertificateCode(),
        correctsId,
        doneOn: doneOn ? new Date(doneOn) : proof.doneOn,
        lawFields: kept.lawFields ?? DbNull,
        signature: kept.signature ?? DbNull,
        why,
      },
    });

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
