import { type Filter, foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { asksStateFor } from "../../requirements/law-views";
import { findLawHere, isLawIn, readLawName, readWhom } from "../../requirements/laws-here";
import { type LawCard } from "../../requirements/requirement-contract";
import { wordsSchema } from "../../requirements/requirement-schema";
import { findLawCard } from "../../requirements/requirements";
import { type Place, readAs } from "../../requirements/where";
import { defineTeamsRead } from "../access/define-teams-capability";
import { type Reads } from "../access/open-door";
import { notThere } from "../access/teams-answer";
import { PICTURED_TRAINING, readPictures } from "../pictures/read-pictures";
import { lawSchema, readLaw } from "./_utils/read-law";
import { readPlaceCode, toPlace } from "./law-reader";
import { findOurTrainings } from "./our-trainings";

export const notForHereSchema = z
  .object({
    country: z.string(),
    region: z.string().nullable(),
    /** The one on the same subject for where the company is. Null where we have none. */
    right: z
      .object({
        cardId: z.string(),
        /** Here, so no browser downloads every law to name one. */
        name: wordsSchema,
        trainingId: uuidSchema().nullable(),
      })
      .nullable(),
  })
  .nullable();

/** Null for a law of that place, or while its state could make it one. */
export async function readNotForHere(
  db: Reads<"teamsTrainings">,
  { card, place }: { card: LawCard; place: Place },
): Promise<z.output<typeof notForHereSchema>> {
  if (isLawIn(card, place)) {
    return null;
  }

  const { country, region = null } = place;
  const here = findLawHere(card, place);

  if (here.kind !== "here") {
    return { country, region, right: null };
  }

  const where = {
    cardId: here.card.id,
    state: { ne: "retired" },
  } satisfies Filter<"teamsTrainings">;

  const training = await db.query.teamsTrainings.findFirst({ columns: { id: true }, where });

  return {
    country,
    region,
    right: {
      cardId: here.card.id,
      name: readLawName(here.card, place),
      trainingId: training?.id ?? null,
    },
  };
}

export const seeLaw = defineTeamsRead({
  input: z.strictObject({ cardId: z.string(), place: z.string().optional() }),
  name: "seeLaw",
  needs: "runs",
  output: lawSchema.extend({
    /** Its country, while the state it's in could change which law this is. */
    asksRegionOf: z.string().nullable(),
    name: wordsSchema,
    notForHere: notForHereSchema,
    picture: lessonIconSchema.nullable(),
    trainingId: uuidSchema().nullable(),
    whom: wordsSchema,
  }),
  reach: "company",
  run: async ({ db }, { cardId, place: code }) => {
    const card = findLawCard(cardId);

    if (!card) {
      return notThere();
    }

    const [company, training, ours] = await Promise.all([
      db.query.teamsCompanies.findFirst().then(foundRow),
      db.query.teamsTrainings.findFirst({
        columns: { ...PICTURED_TRAINING, id: true },
        where: { cardId, state: { ne: "retired" } },
      }),
      findOurTrainings(),
    ]);

    const place = code ? readPlaceCode(code) : toPlace(company);
    const law = findLawHere(card, place);
    const shown = training ?? { cardId, iconId: null };
    const pictureOf = await readPictures([shown]);

    return {
      ...readLaw(card, { ours, reader: readAs(card, { place }) }),
      asksRegionOf: law.kind === "askRegion" || asksStateFor(card, place) ? place.country : null,
      name: readLawName(card, place),
      notForHere: await readNotForHere(db, { card, place }),
      picture: pictureOf(shown),
      trainingId: training?.id ?? null,
      whom: readWhom(card, place),
    };
  },
  tool: false,
});
