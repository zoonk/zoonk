import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { isOrderedFor } from "../../requirements/company-laws";
import { getWayTaught } from "../../requirements/course-hours";
import { findLawCard } from "../../requirements/requirements";
import { defineTeamsRead } from "../access/define-teams-capability";
import { type Coverage, readCoverage } from "./_utils/coverage";
import { getCompanyDay, toIsoDay } from "./_utils/today";
import { listCardChanges } from "./law-changes";
import { type LawDates, getLawDates } from "./law-dates";
import { readPlacedCompany, toRequirementFacts } from "./law-facts";

const daySchema = z.iso.date();

const rowSchema = z.object({
  all: z.int().nonnegative(),
  cardId: z.string().nullable(),
  /** The day its law changes next, or changed not long ago. */
  changesOn: daySchema.nullable(),
  done: z.int().nonnegative(),
  /** Every how many months, as it's given, or as its law wants it before that. Null: once. */
  everyMonths: z.int().nullable(),
  id: uuidSchema(),
  /** Nobody was given it yet, and its law leaves how often to the company. */
  isCompanysChoice: z.boolean(),
  /** A law orders it for them, or may while something about them isn't known. */
  isOrdered: z.boolean(),
  /** What the company has to say first is missing, so it can't be given. */
  isWaiting: z.boolean(),
  taught: z.enum(["elsewhere", "here", "inPerson"]),
  title: z.string(),
});

/**
 * The soonest day still ahead, and how many have it by then, whoever's day passed or never had one included. With
 * no day ahead there's only how many: nothing here is late.
 */
function findNext(counts: readonly Coverage[], today: Date) {
  const waiting = counts.flatMap(({ missing }) => missing.filter(({ excused }) => !excused));
  const ahead = waiting.flatMap(({ dueOn }) => (dueOn && dueOn >= today ? [Number(dueOn)] : []));
  const day = ahead.length > 0 ? Math.min(...ahead) : null;

  const people = new Set(
    waiting
      .filter(({ dueOn }) => day === null || !dueOn || Number(dueOn) <= day)
      .map(({ id }) => id),
  ).size;

  return people > 0 ? { day: day === null ? null : toIsoDay(new Date(day)), people } : null;
}

function getOften(
  given: readonly { everyMonths: number | null }[],
  law: LawDates | null,
): Pick<LawDates, "everyMonths" | "isCompanysChoice"> {
  return given.length > 0 || !law
    ? {
        everyMonths: given.find(({ everyMonths }) => everyMonths)?.everyMonths ?? null,
        isCompanysChoice: false,
      }
    : { everyMonths: law.everyMonths, isCompanysChoice: law.isCompanysChoice };
}

/** What a law or the company makes people do: it has a card, or it comes back every so often. */
export const REQUIRED_TRAININGS = {
  OR: [
    { cardId: { not: null } },
    { assignments: { some: { everyMonths: { not: null }, stoppedAt: null } } },
  ],
  state: { not: "retired" as const },
};

/** Everything a law or the company makes its people do, and how many have it today. */
export const listRequired = defineTeamsRead({
  input: z.strictObject({}),
  name: "listRequired",
  needs: "runs",
  output: z.object({
    /** One for each person and each training here. It says nothing of what else a law asks and nobody set up. */
    given: z.object({ all: z.int().nonnegative(), done: z.int().nonnegative() }),
    next: z.object({ day: daySchema.nullable(), people: z.int().positive() }).nullable(),
    /** The day it is at the company. */
    today: daySchema,
    trainings: z.array(rowSchema),
  }),
  reach: "people",
  run: async ({ db, now }) => {
    const [company, trainings] = await Promise.all([
      readPlacedCompany(db),
      db.teamsTraining.findMany({
        include: {
          assignments: {
            orderBy: { createdAt: "asc" },
            select: { everyMonths: true },
            where: { stoppedAt: null },
          },
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        where: REQUIRED_TRAININGS,
      }),
    ]);

    const today = getCompanyDay(company, now);
    const facts = toRequirementFacts(company);
    const coverage = await readCoverage(db, { today, trainingIds: trainings.map(({ id }) => id) });

    const rows = trainings.map(({ assignments, cardId, id, state, title }) => {
      const card = cardId ? findLawCard(cardId) : null;
      const { all, done } = coverage(id);

      return {
        all,
        cardId,
        changesOn: (card && listCardChanges(card, { facts, today })[0]?.since) ?? null,
        done,
        ...getOften(assignments, card && getLawDates(card, facts)),
        id,
        isOrdered: card !== null && isOrderedFor(card, facts),
        isWaiting: card !== null && state === "draft",
        taught: card ? getWayTaught(card, facts) : ("here" as const),
        title,
      };
    });

    const ordered = rows.filter(({ isOrdered }) => isOrdered);

    return {
      given: {
        all: rows.reduce((sum, { all }) => sum + all, 0),
        done: rows.reduce((sum, { done }) => sum + done, 0),
      },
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
