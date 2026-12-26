import "server-only";
import { eq, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { systemDb } from "../access/system-db";
import { refuse } from "../access/teams-answer";
import { findToUndo } from "../joining/_utils/dropped-list";
import { findEveryRow } from "../people/_utils/every-row";
import { dropUnbegun } from "../work/_utils/drop-unbegun";
import { lockPeople } from "../work/_utils/lock-people";
import { giveMissing } from "../work/give-missing";
import { findListUndo } from "./_utils/kept-records";

export const undoPastTraining = defineTeamsChange({
  input: z.strictObject({ listId: uuidSchema() }),
  // copied-on-purpose: each says for itself who may ask, what it takes and what it answers.
  name: "undoPastTraining",
  needs: "runs",
  output: z.object({ removed: z.int().nonnegative() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { listId }) => {
    const list = await findToUndo(db, { kind: "proofs", listId, now });

    if ((await findListUndo(db, { list, now })) === "lawAsks") {
      return refuse("lawAsks");
    }

    const { organizationId } = actor;
    const system = systemDb(tx, organizationId);

    const proofs = await db.query.teamsProofs.findMany({
      columns: { personId: true, trainingId: true },
      where: { correctedBy: false, importId: listId },
    });

    const personIds = await findEveryRow(
      db,
      proofs.map(({ personId }) => personId),
    );

    await system.delete(tables.teamsProofs).where(eq(tables.teamsProofs.importId, listId));

    await db
      .update(tables.teamsImports)
      .set({ rows: null, undoneAt: now })
      .where(eq(tables.teamsImports.id, listId));

    await lockPeople(tx, { organizationId, personIds });

    await Promise.all(
      [...Map.groupBy(proofs, ({ trainingId }) => trainingId)].map(async ([trainingId, theirs]) => {
        if (trainingId) {
          const whose = await findEveryRow(
            db,
            theirs.map(({ personId }) => personId),
          );

          await dropUnbegun(system, { personIds: whose, trainingId });
        }
      }),
    );

    await giveMissing(tx, { now, organizationId, personIds });

    return {
      aboutId: listId,
      after: null,
      before: { added: proofs.length, fileName: list.fileName },
      output: { removed: proofs.length },
    };
  },
  tool: false,
});
