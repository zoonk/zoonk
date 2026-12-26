import { asc } from "@zoonk/db";
import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { findLawCard } from "../../requirements/requirements";
import { defineTeamsRead } from "../access/define-teams-capability";
import { getWayHere } from "../required/_utils/way-taught";
import { readPlacedCompany, toRequirementFacts } from "../required/law-facts";
import { findOurTrainings } from "../required/our-trainings";
import { getLawGiving, lawGivingSchema } from "./_utils/law-giving";

export const listGiveable = defineTeamsRead({
  input: z.strictObject({}),
  name: "listGiveable",
  needs: "leads",
  output: z.object({
    paths: z.array(z.object({ id: uuidSchema(), title: z.string() })),
    situations: z.array(z.object({ id: uuidSchema(), title: z.string() })),
    trainings: z.array(
      z.object({ id: uuidSchema(), lawGiving: lawGivingSchema, title: z.string() }),
    ),
  }),
  reach: "company",
  run: async ({ db }) => {
    const [company, paths, trainings, situations, ours] = await Promise.all([
      readPlacedCompany(db),
      db.query.teamsPaths.findMany({
        columns: { id: true, title: true },
        orderBy: (row) => [asc(row.title), asc(row.id)],
      }),
      db.query.teamsTrainings.findMany({
        orderBy: (row) => [asc(row.title), asc(row.id)],
        where: { state: "ready" },
        with: { editions: { columns: { id: true } }, situation: true },
      }),
      db.query.teamsSituations.findMany({
        orderBy: (row) => [asc(row.title), asc(row.id)],
        where: { state: "ready" },
      }),
      findOurTrainings(),
    ]);

    const facts = toRequirementFacts(company);

    /** One that people take somewhere else is recorded, never given. */
    const isTakenHere = ({ cardId, editions }: (typeof trainings)[number]) => {
      const card = cardId ? findLawCard(cardId) : null;
      return !card || editions.length > 0 || getWayHere(card, { facts, ours }) === "here";
    };

    return {
      paths,
      situations: situations.map(({ id, title }) => ({ id, title })),
      trainings: trainings
        .filter(
          (training) =>
            isTakenHere(training) && (!training.situation || training.situation.state === "ready"),
        )
        .map(({ cardId, id, title }) => ({ id, lawGiving: getLawGiving(cardId, facts), title })),
    };
  },
  tool: false,
});
