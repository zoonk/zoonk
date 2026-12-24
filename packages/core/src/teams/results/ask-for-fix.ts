import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { oweMessage } from "../messages/owe-message";
import { findKeeper, saveWrongNote } from "../notes/find-notes";
import { maySayStillRight } from "./say-still-right";

const MAX_WORDS = 400;

/**
 * Whoever keeps a course right and can't change it says what's wrong in it. It reaches an owner like any other "this
 * isn't how we do it", and the course still asks if it's right, since nobody changed it yet.
 */
export const askForFix = defineTeamsChange({
  input: z.strictObject({
    /** Made up by the page once, so the same words sent twice are one note. */
    noteId: uuidSchema(),
    trainingId: uuidSchema(),
    words: z.string().trim().min(1).max(MAX_WORDS),
  }),
  name: "askForFix",
  needs: "works",
  output: z.object({ to: z.string() }),
  reach: "company",
  run: async ({ actor, db, tx }, { noteId, trainingId, words }) => {
    const { organizationId, personId } = actor;

    const [training, to] = await Promise.all([
      db.teamsTraining.findFirst({ where: { id: trainingId } }),
      findKeeper(tx, { keeperId: null, organizationId }),
    ]);

    if (training?.state !== "ready" || !maySayStillRight(actor, training) || !to) {
      return notThere();
    }

    const isNew = await saveWrongNote(tx, {
      fromId: personId,
      id: noteId,
      organizationId,
      toId: to.id,
      trainingId,
      words,
    });

    if (isNew) {
      await oweMessage(tx, { about: noteId, kind: "wrong", personId: to.id });
    }

    return { aboutId: trainingId, after: null, before: null, output: { to: to.name } };
  },
  tool: false,
});
