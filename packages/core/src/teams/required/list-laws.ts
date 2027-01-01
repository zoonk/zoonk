import { foundRow } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { asksRegion, listLawsHere, listWorkHere } from "../../requirements/laws-here";
import { WORK_PICTURES } from "../../requirements/work-pictures";
import { defineTeamsRead } from "../access/define-teams-capability";
import { readNamedPictures, readPictures } from "../pictures/read-pictures";
import { getCompanyDay } from "./_utils/today";
import { listWork, readPlaceCode, toPlace, toPlaceCode } from "./law-reader";
import { activitySchema, lawSectionSchema, toLawSections } from "./law-sections";
import { findOurTrainings } from "./our-trainings";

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
    sections: z.array(lawSectionSchema),
    work: z.array(activitySchema).describe("What the company says its people do"),
    workHere: z
      .array(z.object({ activity: activitySchema, picture: lessonIconSchema.nullable() }))
      .describe("What the laws of the place are about"),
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

    const workHere = listWorkHere(place);

    const [pictureOf, pictureNamed] = await Promise.all([
      readPictures(
        listLawsHere(place, work).flatMap(({ cards }) =>
          cards.map(({ id }) => ({ cardId: id, iconId: null })),
        ),
      ),
      readNamedPictures(workHere.map((activity) => WORK_PICTURES[activity])),
    ]);

    return {
      asksRegion: isAsking,
      isElsewhere: toPlaceCode(place) !== toPlaceCode(own),
      place: { country: place.country, region: place.region ?? null },
      sections: isAsking ? [] : toLawSections(place, { idOf, ours, pictureOf, today, work }),
      work,
      workHere: workHere.map((activity) => ({
        activity,
        picture: pictureNamed(WORK_PICTURES[activity]),
      })),
    };
  },
  tool: true,
});
