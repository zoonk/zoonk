import { type Filter, asc, db as everywhere, foundRow } from "@zoonk/db";
import { earliest, toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { type Clock, getClock } from "../../requirements/clocks";
import { getWayTaught } from "../../requirements/course-hours";
import { defineTeamsRead } from "../access/define-teams-capability";
import { readPictures } from "../pictures/read-pictures";
import { listLoose, looseSchema } from "../proof/loose-records";
import { UNWRITTEN, findUnwrittenLaws } from "../writing/law-courses";
import { type Coverage, readCoverage } from "./_utils/coverage";
import { getCompanyDay } from "./_utils/today";
import { wayTaughtSchema } from "./_utils/way-taught";
import { listCardChanges } from "./law-changes";
import { findLaw } from "./law-reader";
import { roundSchema } from "./often";

const daySchema = z.iso.date();

const rowSchema = roundSchema.extend({
  all: z.int().nonnegative(),
  cardId: z.string().nullable(),
  changesOn: daySchema.nullable(),
  done: z.int().nonnegative().describe("People it still counts for today"),
  id: uuidSchema(),
  isGiven: z.boolean().describe("False: nobody was asked, and it only has the records there are"),
  isLaw: z.boolean().describe("A law orders it of somebody, whether or not of this company"),
  isWaiting: z.boolean(),
  nextOn: daySchema
    .nullable()
    .describe("The nearest day somebody has to take it by, or it stops being good for somebody"),
  picture: lessonIconSchema.nullable(),
  recorded: z.int().nonnegative().describe("People with a record of it, good or not anymore"),
  taught: wayTaughtSchema,
  title: z.string(),
  unwritten: z
    .enum(UNWRITTEN)
    .nullable()
    .describe("It was given, and nobody has it before our course on its law is written"),
});

/** The nearest day somebody has to have it by, or with nobody left the nearest one it stops being good. */
function findNextDay({ covered, missing }: Coverage): string | null {
  const open = missing.filter(({ excused }) => !excused);
  const days = open.length > 0 ? open.map(({ dueOn }) => dueOn) : covered.map(({ until }) => until);
  const known = days.filter((day) => day !== null);
  return known.length > 0 ? toIsoDay(earliest(...known)) : null;
}

/** What a law asks comes around as it says, also where the company gave it once. The rest is as the company gave it. */
function getOften({
  given,
  isLaw,
  law,
}: {
  given: readonly { everyMonths: number | null }[];
  isLaw: boolean;
  law: Clock | null;
}): Pick<Clock, "everyMonths" | "monthsAtFirst" | "often"> {
  const everyMonths = given.find((giving) => giving.everyMonths)?.everyMonths ?? null;

  return law && !everyMonths && (isLaw || given.length === 0)
    ? { everyMonths: law.everyMonths, monthsAtFirst: law.monthsAtFirst, often: law.often }
    : { everyMonths, monthsAtFirst: null, often: "says" };
}

export const REQUIRED_TRAININGS = {
  OR: [
    { cardId: { isNotNull: true } },
    { assignments: { everyMonths: { isNotNull: true }, stoppedAt: { isNull: true } } },
  ],
  state: { ne: "retired" as const },
} satisfies Filter<"teamsTrainings">;

export const listRequired = defineTeamsRead({
  input: z.strictObject({}),
  name: "listRequired",
  needs: "runs",
  output: z.object({
    /** One for each person and each training here. It says nothing of what else a law asks and nobody set up. */
    given: z.object({ all: z.int().nonnegative(), done: z.int().nonnegative() }),
    /** Trainings from before Zoonk or another school, kept by their own name: none of the ones below. */
    loose: z.array(looseSchema),
    today: daySchema,
    trainings: z.array(rowSchema),
  }),
  reach: "people",
  run: async ({ actor, db, now }) => {
    const [company, trainings, loose] = await Promise.all([
      db.query.teamsCompanies.findFirst().then(foundRow),
      db.query.teamsTrainings.findMany({
        orderBy: (row) => [asc(row.createdAt), asc(row.id)],
        where: REQUIRED_TRAININGS,
        with: {
          assignments: {
            columns: { everyMonths: true },
            orderBy: (row) => [asc(row.createdAt), asc(row.id)],
            where: { stoppedAt: { isNull: true } },
          },
        },
      }),
      listLoose(db),
    ]);

    const today = getCompanyDay(company, now);
    const coverage = await readCoverage(db, { today, trainingIds: trainings.map(({ id }) => id) });

    const [pictureOf, unwritten] = await Promise.all([
      readPictures(trainings),
      findUnwrittenLaws(everywhere, {
        organizationId: actor.organizationId,
        trainingIds: trainings.flatMap(({ assignments, id }) =>
          assignments.length > 0 && coverage(id).all === 0 ? [id] : [],
        ),
      }),
    ]);

    const rows = trainings.map((training) => {
      const { assignments, cardId, id, state, title } = training;
      const law = findLaw(company, training);
      const isLaw = law?.card.basis === "law";
      const covers = coverage(id);
      const { all, done, isAsked, recorded } = covers;

      return {
        all,
        cardId,
        changesOn: (law && listCardChanges(law, today)[0]?.since) ?? null,
        done,
        ...getOften({ given: assignments, isLaw, law: law && getClock(law.card, law.reader) }),
        id,
        isGiven: isAsked,
        isLaw,
        isWaiting: law !== null && state === "draft",
        nextOn: findNextDay(covers),
        picture: pictureOf(training),
        recorded,
        taught: law ? getWayTaught(law.card, law.reader) : ("here" as const),
        title,
        unwritten: unwritten.get(id) ?? null,
      };
    });

    return {
      given: {
        all: rows.reduce((sum, { all }) => sum + all, 0),
        done: rows.reduce((sum, { done }) => sum + done, 0),
      },
      loose,
      today: toIsoDay(today),
      trainings: rows,
    };
  },
  tool: true,
});
