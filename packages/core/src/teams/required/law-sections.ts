import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { getClock } from "../../requirements/clocks";
import { getWayTaught } from "../../requirements/course-hours";
import { listLawsHere, readLawName, readWhoLine } from "../../requirements/laws-here";
import { ACTIVITIES, type Activity, type LawCard } from "../../requirements/requirement-contract";
import { wordsSchema } from "../../requirements/requirement-schema";
import { hasLessons } from "../../requirements/requirements";
import { type Place } from "../../requirements/where";
import { type FindPicture } from "../pictures/read-pictures";
import { wayTaughtSchema } from "./_utils/way-taught";
import { roundSchema } from "./often";

export const activitySchema = z.enum(ACTIVITIES);

const lawSchema = z.object({
  cardId: z.string(),
  isRead: z.boolean().describe("False where we couldn't read or settle the place's own rule"),
  lessons: z.int().nullable().describe("In our course on it. Null with none to give"),
  name: wordsSchema,
  picture: lessonIconSchema.nullable(),
  rounds: z.array(roundSchema).describe("How often again, one for each of the law's schedules"),
  startsOn: z.iso.date().nullable().describe("The day it starts, while that's ahead"),
  taught: wayTaughtSchema.describe(
    "`here`: with our course, which is written the first time somebody gives it. Anything else is recorded, never given",
  ),
  trainingId: uuidSchema().nullable().describe("Null until it's on the company's list"),
  who: wordsSchema.describe(
    "Whom the law is for. Whether that's this company is the company's to say",
  ),
});

export const lawSectionSchema = z.object({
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

/** The list itself, which reads nothing of the company's by itself. */
export function toLawSections(
  place: Place,
  {
    idOf,
    pictureOf,
    today,
    work,
  }: {
    /** The training of each law that's on the company's list. */
    idOf: ReadonlyMap<string | null, string>;
    pictureOf: FindPicture;
    today: string;
    work: readonly Activity[];
  },
): z.output<typeof lawSectionSchema>[] {
  return listLawsHere(place, work).map(({ about, cards }) => ({
    about,
    laws: cards.map((card) => {
      const taught = getWayTaught(card, { place });
      const inCity = about.kind === "city" ? toCityWho(card, about.place) : undefined;

      return {
        cardId: card.id,
        isRead: card.basis !== "maybe",
        lessons: hasLessons(card) && taught === "here" ? card.lessons.length : null,
        name: readLawName(card, place, about.kind === "city" ? about.place.city : undefined),
        picture: pictureOf({ cardId: card.id, iconId: null }),
        // A city's part of a state's law has dates of its own, which its page says. What no law asks for has none.
        rounds: inCity || about.kind === "noLaw" ? [] : listRounds(card, place),
        startsOn: findStart(card, today),
        taught,
        trainingId: idOf.get(card.id) ?? null,
        who: inCity ?? readWhoLine(card, place),
      };
    }),
  }));
}
