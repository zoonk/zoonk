import { asc, foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import "server-only";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { defineTeamsRead } from "../access/define-teams-capability";
import { readPictures } from "../pictures/read-pictures";
import { getWayHere } from "../required/_utils/way-taught";
import { findLaw } from "../required/law-reader";
import { findOurTrainings } from "../required/our-trainings";
import { getLawGiving, lawGivingSchema } from "./_utils/law-giving";

export const listGiveable = defineTeamsRead({
  input: z.strictObject({}),
  name: "listGiveable",
  needs: "leads",
  output: z.object({
    paths: z.array(z.object({ id: uuidSchema(), title: z.string() })),
    situations: z.array(
      z.object({ id: uuidSchema(), picture: lessonIconSchema.nullable(), title: z.string() }),
    ),
    trainings: z.array(
      z.object({
        id: uuidSchema(),
        lawGiving: lawGivingSchema,
        picture: lessonIconSchema.nullable(),
        title: z.string(),
      }),
    ),
  }),
  reach: "company",
  run: async ({ db }) => {
    const [company, paths, trainings, situations, ours] = await Promise.all([
      db.query.teamsCompanies.findFirst().then(foundRow),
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

    const pictureOf = await readPictures([...trainings, ...situations]);
    const laws = new Map(trainings.map((training) => [training.id, findLaw(company, training)]));

    /** One that people take somewhere else is recorded, never given. */
    const isTakenHere = ({ editions, id }: (typeof trainings)[number]) => {
      const law = laws.get(id);

      return (
        !law || editions.length > 0 || getWayHere(law.card, { ours, reader: law.reader }) === "here"
      );
    };

    return {
      paths,
      situations: situations.map((situation) => ({
        id: situation.id,
        picture: pictureOf(situation),
        title: situation.title,
      })),
      trainings: trainings
        .filter(
          (training) =>
            isTakenHere(training) && (!training.situation || training.situation.state === "ready"),
        )
        .map((training) => {
          const { id, title } = training;
          const law = laws.get(id);

          return {
            id,
            lawGiving: law ? getLawGiving(law.card, law.reader) : null,
            picture: pictureOf(training),
            title,
          };
        }),
    };
  },
  tool: false,
});
