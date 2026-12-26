import { type Filter, asc } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type Clock, getClock } from "../../requirements/clocks";
import { isOrderedFor } from "../../requirements/company-laws";
import { findLawCard } from "../../requirements/requirements";
import { defineTeamsRead } from "../access/define-teams-capability";
import { listLoose, looseSchema } from "../proof/loose-records";
import { type Coverage, readCoverage } from "./_utils/coverage";
import { getCompanyDay } from "./_utils/today";
import { getWayHere, wayHereSchema } from "./_utils/way-taught";
import { listCardChanges } from "./law-changes";
import { readPlacedCompany, toRequirementFacts } from "./law-facts";
import { oftenSchema } from "./often";
import { findOurTrainings } from "./our-trainings";

const daySchema = z.iso.date();

const rowSchema = z.object({
  all: z.int().nonnegative(),
  cardId: z.string().nullable(),
  changesOn: daySchema.nullable(),
  done: z.int().nonnegative().describe("People it still counts for today"),
  everyMonths: z.int().nullable(),
  id: uuidSchema(),
  isOrdered: z.boolean(),
  isWaiting: z.boolean(),
  monthsAtFirst: z.int().nullable(),
  often: oftenSchema,
  taught: wayHereSchema,
  title: z.string(),
});

/**
 * Whoever is late comes first, since the day they were to have it by. With nobody late it's whoever has it by the next
 * day, no day at all included, and with no day ahead there's only how many.
 */
function findNext(counts: readonly Coverage[], today: Date) {
  const waiting = counts.flatMap(({ missing }) => missing.filter(({ excused }) => !excused));
  const late = waiting.filter(({ dueOn }) => dueOn && dueOn < today);

  if (late.length > 0) {
    return {
      day: toIsoDay(new Date(Math.min(...late.map(({ dueOn }) => Number(dueOn))))),
      isLate: true,
      people: new Set(late.map(({ id }) => id)).size,
    };
  }

  const ahead = waiting.flatMap(({ dueOn }) => (dueOn && dueOn >= today ? [Number(dueOn)] : []));
  const day = ahead.length > 0 ? Math.min(...ahead) : null;

  const people = new Set(
    waiting
      .filter(({ dueOn }) => day === null || !dueOn || Number(dueOn) <= day)
      .map(({ id }) => id),
  ).size;

  return people > 0
    ? { day: day === null ? null : toIsoDay(new Date(day)), isLate: false, people }
    : null;
}

/** What a law asks comes around as it says, also where the company gave it once. The rest is as the company gave it. */
function getOften({
  given,
  isOrdered,
  law,
}: {
  given: readonly { everyMonths: number | null }[];
  isOrdered: boolean;
  law: Clock | null;
}): Pick<Clock, "everyMonths" | "monthsAtFirst" | "often"> {
  const everyMonths = given.find((giving) => giving.everyMonths)?.everyMonths ?? null;

  return law && !everyMonths && (isOrdered || given.length === 0)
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
    next: z
      .object({ day: daySchema.nullable(), isLate: z.boolean(), people: z.int().positive() })
      .nullable(),
    today: daySchema,
    trainings: z.array(rowSchema),
  }),
  reach: "people",
  run: async ({ db, now }) => {
    const [company, trainings, ours, loose] = await Promise.all([
      readPlacedCompany(db),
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
      findOurTrainings(),
      listLoose(db),
    ]);

    const today = getCompanyDay(company, now);
    const facts = toRequirementFacts(company);
    const coverage = await readCoverage(db, { today, trainingIds: trainings.map(({ id }) => id) });

    const rows = trainings.map(({ assignments, cardId, id, state, title }) => {
      const card = cardId ? findLawCard(cardId) : null;
      const isOrdered = card !== null && isOrderedFor(card, facts);
      const { all, done } = coverage(id);

      return {
        all,
        cardId,
        changesOn: (card && listCardChanges(card, { facts, today })[0]?.since) ?? null,
        done,
        ...getOften({ given: assignments, isOrdered, law: card && getClock(card, facts) }),
        id,
        isOrdered,
        isWaiting: card !== null && state === "draft",
        taught: card ? getWayHere(card, { facts, ours }) : ("here" as const),
        title,
      };
    });

    const ordered = rows.filter(({ isOrdered }) => isOrdered);

    return {
      given: {
        all: rows.reduce((sum, { all }) => sum + all, 0),
        done: rows.reduce((sum, { done }) => sum + done, 0),
      },
      loose,
      next: findNext(
        rows.map(({ id }) => coverage(id)),
        today,
      ),
      today: toIsoDay(today),
      trainings: [...ordered, ...rows.filter(({ isOrdered }) => !isOrdered)],
    };
  },
  tool: true,
});
