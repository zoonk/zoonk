import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type RequirementFacts, holdsFor } from "../../requirements/applies-to";
import { getWayTaught } from "../../requirements/course-hours";
import { type LawCard, NEEDS } from "../../requirements/requirement-contract";
import { findLawCard } from "../../requirements/requirements";
import { defineTeamsRead } from "../access/define-teams-capability";
import { holdsNeed } from "../access/teams-actor";
import { notThere } from "../access/teams-answer";
import { readCoverage } from "./_utils/coverage";
import { dutySchema, listDuties, listTickers } from "./_utils/duties";
import { isAsked } from "./_utils/is-asked";
import { toLawPointKey } from "./_utils/law-lessons";
import { listAsks } from "./_utils/list-asks";
import { readWhatsLeft } from "./_utils/read-whats-left";
import { takesClass } from "./_utils/takes-class";
import { getCompanyDay, toIsoDay } from "./_utils/today";
import { WHATS_LEFT } from "./_utils/whats-left";
import { companyPartSchema, listMissingNeeds, readCompanyPart } from "./company-part";
import { listCardChanges } from "./law-changes";
import { getLawDates } from "./law-dates";
import { readPlacedCompany, toRequirementFacts } from "./law-facts";
import { findOurTrainings } from "./our-trainings";

const daySchema = z.iso.date();
const namedSchema = z.object({ id: uuidSchema(), name: z.string() });

const missingSchema = namedSchema.extend({
  dueOn: daySchema.nullable(),
  /** Out until they're back, or excused from this one until a day. `until` is null while nobody knows it. */
  excused: z
    .object({ isAway: z.boolean(), until: daySchema.nullable(), why: z.string().nullable() })
    .nullable(),
  hasStarted: z.boolean(),
  left: z.enum(WHATS_LEFT).nullable(),
  workId: uuidSchema().nullable(),
});

function getKeepYears({ proof }: LawCard, facts: RequirementFacts): number | null {
  const years = proof.keep
    .filter((clause) => !clause.for || holdsFor(clause.for, facts))
    .map((clause) => clause.years);

  return years.length > 0 ? Math.max(...years) : null;
}

/** What its law says to a company like this one. A course of the company's own has none. */
function readOfLaw(
  card: LawCard | null,
  { facts, today }: { facts: RequirementFacts; today: Date },
) {
  return card
    ? {
        askIds: listAsks(card, facts).map(({ id }) => id),
        changesOn: listCardChanges(card, { facts, today })[0]?.since ?? null,
        dates: getLawDates(card, facts),
        keepYears: getKeepYears(card, facts),
        taught: getWayTaught(card, facts),
      }
    : { askIds: [], changesOn: null, dates: null, keepYears: null, taught: "here" as const };
}

/** One thing a law or the company makes its people do: who's missing, and what the company still has to say. */
export const readRequired = defineTeamsRead({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "readRequired",
  needs: "leads",
  output: z.object({
    all: z.int().nonnegative(),
    /** What the law asks of a company like this one, by the lines of its card. */
    askIds: z.array(z.string()),
    cardId: z.string().nullable(),
    /** The day its law changes next, or changed not long ago. */
    changesOn: daySchema.nullable(),
    dates: z
      .object({
        dueInDays: z.int().nullable(),
        everyMonths: z.int().nullable(),
        isCompanysChoice: z.boolean(),
      })
      .nullable(),
    done: z.int().nonnegative(),
    /** What the law asks the company to do itself, for whoever runs training. A team's lead has none of it. */
    duties: z.array(dutySchema),
    everyMonths: z.int().nullable(),
    id: uuidSchema(),
    /** The law asks it of a company like this one, so it stays on its list. */
    isAsked: z.boolean(),
    isGiven: z.boolean(),
    /** They changed our course, so it's theirs. */
    isOwnCourse: z.boolean(),
    isReady: z.boolean(),
    /** For how long the law wants the record kept, or null when it doesn't say. */
    keepYears: z.int().nullable(),
    /** Those our lessons are written in. */
    languages: z.array(z.string()),
    missing: z.array(missingSchema),
    missingNeeds: z.array(z.enum(NEEDS)),
    part: companyPartSchema
      .omit({ ticks: true })
      .extend({
        answerer: namedSchema.nullable(),
        otherAnswerer: namedSchema.nullable(),
        policy: z
          .object({ language: z.string(), title: z.string().nullable(), words: z.string() })
          .nullable(),
      }),
    /** Whoever is asking, when somebody else has to record theirs. Null for whoever runs the company. */
    selfId: uuidSchema().nullable(),
    /** A class in a room counts for something, so who was there can be recorded. */
    takesClass: z.boolean(),
    taught: z.enum(["elsewhere", "here", "inPerson"]),
    title: z.string(),
    /** The day it is at the company. */
    today: z.date(),
    /** In their own copy, what the law asks and no lesson is known to teach since somebody changed it. */
    untaughtIds: z.array(z.string()),
  }),
  reach: "people",
  run: async ({ actor, db, now }, { trainingId }) => {
    const [company, training, ours] = await Promise.all([
      readPlacedCompany(db),
      db.teamsTraining.findFirst({
        include: {
          assignments: { select: { everyMonths: true }, where: { stoppedAt: null } },
          editions: { select: { id: true } },
          points: { select: { key: true }, where: { state: "open" } },
          policy: true,
        },
        where: { id: trainingId, state: { not: "retired" } },
      }),
      findOurTrainings(),
    ]);

    if (!training) {
      return notThere();
    }

    const card = training.cardId ? findLawCard(training.cardId) : null;
    const facts = toRequirementFacts(company);
    const today = getCompanyDay(company, now);
    const part = readCompanyPart(training);
    const runs = holdsNeed(actor, "runs");
    const answererIds = [training.answererId, training.otherAnswererId].filter((id) => id !== null);

    const [coverage, named, left] = await Promise.all([
      readCoverage(db, { today, trainingIds: [trainingId] }),
      db.names.findMany({ where: { id: { in: [...answererIds, ...listTickers(part)] } } }),
      readWhatsLeft(db, {
        now,
        organizationId: actor.organizationId,
        trainings: { id: trainingId },
      }),
    ]);

    const { all, done, missing } = coverage(trainingId);

    const nameOf = (id: string | null) => named.find((person) => person.id === id) ?? null;
    const { assignments, editions, points, policy } = training;
    const open = new Set(points.map(({ key }) => key));

    return {
      ...readOfLaw(card, { facts, today }),
      all,
      cardId: training.cardId,
      done,
      // They're for whoever runs training.
      duties: runs
        ? listDuties({
            card,
            coverage: { all, done },
            facts,
            hasPolicy: policy !== null,
            names: named,
            part,
          })
        : [],
      everyMonths: assignments.find(({ everyMonths }) => everyMonths)?.everyMonths ?? null,
      id: trainingId,
      isAsked: isAsked(company, training),
      isGiven: assignments.length > 0,
      isOwnCourse: editions.length > 0,
      isReady: training.state === "ready",
      languages: [...((card && ours.get(card.id)?.languages) ?? [])],
      missing: missing.map(({ dueOn, excused, ...person }) => ({
        ...person,
        dueOn: dueOn && toIsoDay(dueOn),
        excused: excused && { ...excused, until: excused.until && toIsoDay(excused.until) },
        left: (person.workId && left.get(person.workId)) || null,
      })),
      missingNeeds: card ? listMissingNeeds(card, training) : [],
      part: {
        ...part,
        answerer: nameOf(training.answererId),
        otherAnswerer: nameOf(training.otherAnswererId),
        policy,
      },
      selfId: runs ? null : actor.personId,
      takesClass:
        training.state === "ready" && takesClass({ law: card && { card, facts }, training }),
      title: training.title,
      today,
      untaughtIds: card
        ? card.asks.filter(({ id }) => open.has(toLawPointKey(id))).map(({ id }) => id)
        : [],
    };
  },
  tool: false,
});
