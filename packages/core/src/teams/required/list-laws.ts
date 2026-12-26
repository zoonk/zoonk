import { foundRow } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getClock } from "../../requirements/clocks";
import {
  asksRegion,
  listLawsHere,
  listWorkHere,
  readLawName,
  readWhoLine,
} from "../../requirements/laws-here";
import { ACTIVITIES, type LawCard } from "../../requirements/requirement-contract";
import { wordsSchema } from "../../requirements/requirement-schema";
import { hasLessons } from "../../requirements/requirements";
import { type Place } from "../../requirements/where";
import { defineTeamsRead } from "../access/define-teams-capability";
import { getCompanyDay } from "./_utils/today";
import { getWayHere } from "./_utils/way-taught";
import { listWork, readPlaceCode, toPlace, toPlaceCode } from "./law-reader";
import { roundSchema } from "./often";
import { findOurTrainings } from "./our-trainings";

const activitySchema = z.enum(ACTIVITIES);

const lawSchema = z.object({
  cardId: z.string(),
  isRead: z.boolean().describe("False where we couldn't read or settle the place's own rule"),
  lessons: z.int().nullable().describe("In our course on it. Null with none ready to give"),
  name: wordsSchema,
  rounds: z.array(roundSchema).describe("How often again, one for each of the law's schedules"),
  startsOn: z.iso.date().nullable().describe("The day it starts, while that's ahead"),
  trainingId: uuidSchema().nullable().describe("Null until it's on the company's list"),
  who: wordsSchema.describe(
    "Whom the law is for. Whether that's this company is the company's to say",
  ),
});

const sectionSchema = z.object({
  about: z.discriminatedUnion("kind", [
    z.object({ activity: activitySchema, isPicked: z.boolean(), kind: z.literal("work") }),
    z.object({
      kind: z.literal("city"),
      place: z.object({ city: z.string(), country: z.string(), region: z.string().optional() }),
    }),
    z.object({ kind: z.literal("everybody") }),
    z.object({ kind: z.literal("noLaw") }),
  ]),
  laws: z.array(lawSchema),
});

type Law = z.output<typeof lawSchema>;

/** One group it's already for is enough for it to have started. */
function findStart({ groups }: LawCard, today: string): string | null {
  const days = groups.flatMap(({ since }) => since ?? []);
  const [first] = days.toSorted();
  return days.length === groups.length && first && first > today ? first : null;
}

function listRounds(card: LawCard, place: Place): Law["rounds"] {
  const schedules = card.schedules?.map(({ id }) => id) ?? [null];

  const rounds = schedules.map((schedule) => {
    const { everyMonths, monthsAtFirst, often } = getClock(card, { place, schedule });
    return { everyMonths, monthsAtFirst, often };
  });

  return [...new Map(rounds.map((round) => [JSON.stringify(round), round])).values()];
}

function toCityWho({ who }: LawCard, { city }: { city: string }): Law["who"] | undefined {
  return who.cities?.find(({ place }) => place.city === city)?.words;
}

/** Every law of a place, what the company ticked first. What matched is all it says: never that a law is theirs. */
export const readLawList = defineTeamsRead({
  input: z.strictObject({
    place: z
      .string()
      .regex(/^[A-Z]{2}(?:-[A-Z\d]{1,3})?$/u)
      .optional()
      .describe("A country, or one of its states such as US-CA. Without it, the company's own"),
  }),
  name: "readLawList",
  needs: "runs",
  output: z.object({
    asksRegion: z.boolean().describe("The place has state laws, and nobody said which state"),
    isElsewhere: z.boolean(),
    place: z.object({ country: z.string(), region: z.string().nullable() }),
    sections: z.array(sectionSchema),
    work: z.array(activitySchema).describe("What the company says its people do"),
    workHere: z.array(activitySchema).describe("What the laws of the place are about"),
  }),
  reach: "company",
  run: async ({ db, now }, { place: code }) => {
    const [company, trainings, ours] = await Promise.all([
      db.query.teamsCompanies.findFirst().then(foundRow),
      db.query.teamsTrainings.findMany({
        columns: { cardId: true, id: true },
        where: { cardId: { isNotNull: true }, state: { ne: "retired" } },
      }),
      findOurTrainings(),
    ]);

    const own = toPlace(company);
    const place = code ? readPlaceCode(code) : own;
    const today = toIsoDay(getCompanyDay(company, now));
    const idOf = new Map(trainings.map(({ cardId, id }) => [cardId, id]));
    const work = listWork(company);
    const isAsking = asksRegion(place);

    return {
      asksRegion: isAsking,
      isElsewhere: toPlaceCode(place) !== toPlaceCode(own),
      place: { country: place.country, region: place.region ?? null },
      sections: isAsking
        ? []
        : listLawsHere(place, work).map(({ about, cards }) => ({
            about,
            laws: cards.map((card) => {
              const inCity = about.kind === "city" ? toCityWho(card, about.place) : undefined;

              return {
                cardId: card.id,
                isRead: card.basis !== "maybe",
                lessons:
                  hasLessons(card) && getWayHere(card, { ours, reader: { place } }) === "here"
                    ? card.lessons.length
                    : null,
                name: readLawName(
                  card,
                  place,
                  about.kind === "city" ? about.place.city : undefined,
                ),
                // A city's part of a state's law has dates of its own, which its page says. What no law asks for has none.
                rounds: inCity || about.kind === "noLaw" ? [] : listRounds(card, place),
                startsOn: findStart(card, today),
                trainingId: idOf.get(card.id) ?? null,
                who: inCity ?? readWhoLine(card, place),
              };
            }),
          })),
      work,
      workHere: listWorkHere(place),
    };
  },
  tool: true,
});
