import { desc } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { findEveryRow } from "../people/_utils/every-row";
import { proofRecordSchema, toProofRecord } from "./_utils/proof-record";

/** The last record somebody has of one training, for whoever may correct it. */
export const seeRecord = defineTeamsRead({
  input: z.strictObject({ personId: uuidSchema(), trainingId: uuidSchema() }),
  name: "seeRecord",
  needs: "runs",
  output: z.object({
    record: proofRecordSchema
      .pick({
        doneOn: true,
        id: true,
        jobTitle: true,
        minutes: true,
        name: true,
        source: true,
        taught: true,
      })
      .nullable(),
  }),
  reach: "people",
  run: async ({ db }, { personId, trainingId }) => {
    const proof = await db.query.teamsProofs.findFirst({
      orderBy: (row) => [desc(row.doneOn), desc(row.id)],
      where: {
        correctedBy: false,
        personId: { in: await findEveryRow(db, [personId]) },
        trainingId,
      },
    });

    return { record: proof ? toProofRecord(proof) : null };
  },
  tool: false,
});
