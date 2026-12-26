import { type Filter } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type RequirementFacts } from "../../requirements/applies-to";
import { getClock } from "../../requirements/clocks";
import { findLawHere, isOrderedFor } from "../../requirements/company-laws";
import { type LawCard } from "../../requirements/requirement-contract";
import { wordsSchema } from "../../requirements/requirement-schema";
import { findLawCard } from "../../requirements/requirements";
import { listRules } from "../../requirements/rules";
import { decidePlace } from "../../requirements/where";
import { defineTeamsRead } from "../access/define-teams-capability";
import { type Reads } from "../access/open-door";
import { notThere } from "../access/teams-answer";
import { listAsks } from "./_utils/list-asks";
import { rulesSchema } from "./_utils/rules-schema";
import { getWayHere, isCityMissing, wayHereSchema } from "./_utils/way-taught";
import { readLawFacts, readPlacedCompany, toRequirementFacts } from "./law-facts";
import { oftenSchema } from "./often";
import { type OurTraining, findOurTrainings } from "./our-trainings";

export const notForHereSchema = z
  .object({
    country: z.string(),
    region: z.string().nullable(),
    /** The one on the same subject for where the company is. Null where we have none. */
    right: z
      .object({
        cardId: z.string(),
        everyMonths: z.int().nullable(),
        isOrdered: z.boolean(),
        monthsAtFirst: z.int().nullable(),
        /** Here, so no browser downloads every law to name one. */
        name: wordsSchema,
        often: oftenSchema,
        taught: wayHereSchema,
        trainingId: uuidSchema().nullable(),
      })
      .nullable(),
  })
  .nullable();

function pickOften(card: LawCard, facts: RequirementFacts) {
  const { everyMonths, monthsAtFirst, often } = getClock(card, facts);
  return { everyMonths, monthsAtFirst, often };
}

/** Null for a law of the company's own place, or while its state could make it one. */
export async function readNotForHere(
  db: Reads<"teamsTrainings">,
  {
    card,
    facts,
    ours,
  }: { card: LawCard; facts: RequirementFacts; ours: ReadonlyMap<string, OurTraining> },
): Promise<z.output<typeof notForHereSchema>> {
  const { country, region = null } = facts.place;

  if (decidePlace(card.places, facts.place) !== false) {
    return null;
  }

  const here = findLawHere(card, facts.place);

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
      ...pickOften(here.card, facts),
      isOrdered: isOrderedFor(here.card, facts),
      name: here.card.name,
      taught: getWayHere(here.card, { facts, ours }),
      trainingId: training?.id ?? null,
    },
  };
}

export const seeLaw = defineTeamsRead({
  input: z.strictObject({ cardId: z.string() }),
  name: "seeLaw",
  needs: "runs",
  output: z.object({
    askIds: z.array(z.string()),
    /** Its country, while the state it's in could change which law this is and nobody said they don't know it. */
    asksRegionOf: z.string().nullable(),
    isCityMissing: z.boolean(),
    notForHere: notForHereSchema,
    rules: rulesSchema,
    taught: wayHereSchema,
    trainingId: uuidSchema().nullable(),
  }),
  reach: "company",
  run: async ({ db }, { cardId }) => {
    const card = findLawCard(cardId);

    if (!card) {
      return notThere();
    }

    const [company, training, ours] = await Promise.all([
      readPlacedCompany(db),
      db.query.teamsTrainings.findFirst({
        columns: { id: true },
        where: { cardId, state: { ne: "retired" } },
      }),
      findOurTrainings(),
    ]);

    const here = toRequirementFacts(company);
    const isForHere = decidePlace(card.places, here.place) === true;
    const law = findLawHere(card, here.place);
    const isAsking = law.kind === "askRegion" && !readLawFacts(company).skipped.includes("region");
    const [place] = card.places;

    // A law of another place says what it asks there.
    const facts = isForHere || !place ? here : { place };

    return {
      askIds: (isForHere ? listAsks(card, facts) : card.asks).map(({ id }) => id),
      asksRegionOf: isAsking ? law.country : null,
      isCityMissing: isForHere && isCityMissing(card, facts),
      notForHere: await readNotForHere(db, { card, facts: here, ours }),
      rules: listRules(card, facts),
      taught: getWayHere(card, { facts, ours }),
      trainingId: training?.id ?? null,
    };
  },
  tool: false,
});
