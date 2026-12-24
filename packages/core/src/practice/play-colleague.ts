import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnRead } from "../teams/access/define-teams-capability";
import { notThere } from "../teams/access/teams-answer";
import { readRun } from "./practice-run";

/** What somebody who plays the other person needs in their hand, secrets included. Only for whoever took that side. */
export const seeColleaguePart = defineOwnRead({
  input: z.strictObject({ runId: uuidSchema() }),
  name: "seeColleaguePart",
  output: z.object({
    cues: z.array(z.object({ moment: z.string(), reply: z.string() })),
    hides: z.string(),
    isEnded: z.boolean(),
    limit: z.string(),
    name: z.string(),
    situationId: z.string().nullable(),
    title: z.string(),
    wants: z.string(),
  }),
  run: async ({ db }, { runId }) => {
    const { page, run } = await readRun(db, runId);

    if (run.channel !== "colleague" || page.side !== "play") {
      return notThere();
    }

    const { cues, hides, limit, person, title, wants } = page.scene;

    return {
      cues,
      hides,
      isEnded: run.endedAt !== null,
      limit,
      name: person.name,
      situationId: run.situationId,
      title,
      wants,
    };
  },
});
