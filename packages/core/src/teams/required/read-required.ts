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
import { getCompanyDay, toIsoDay } from "./_utils/today";
import { listWaitingSheets } from "./_utils/waiting-sheets";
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
  waitsForSheet: z.boolean(),
  workId: uuidSchema().nullable(),
});

function getKeepYears({ proof }: LawCard, facts: RequirementFacts): number | null {
  const years = proof.keep
    .filter((clause) => !clause.for || holdsFor(clause.for, facts))
    .map((clause) => clause.years);

  return years.length > 0 ? Math.max(...years) : null;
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

    const [coverage, named] = await Promise.all([
      readCoverage(db, { today, trainingIds: [trainingId] }),
      db.names.findMany({ where: { id: { in: [...answererIds, ...listTickers(part)] } } }),
    ]);

    const { all, done, missing } = coverage(trainingId);

    const sheets = new Set(
      await listWaitingSheets({
        now,
        organizationId: actor.organizationId,
        personIds: missing.map(({ id }) => id),
        trainingId,
      }),
    );

    const nameOf = (id: string | null) => named.find((person) => person.id === id) ?? null;
    const { assignments, editions, points, policy } = training;
    const open = new Set(points.map(({ key }) => key));

    return {
      all,
      askIds: card ? listAsks(card, facts).map(({ id }) => id) : [],
      cardId: training.cardId,
      changesOn: (card && listCardChanges(card, { facts, today })[0]?.since) ?? null,
      dates: card && getLawDates(card, facts),
      done,
      duties:
        card && runs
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
      keepYears: card && getKeepYears(card, facts),
      languages: [...((card && ours.get(card.id)?.languages) ?? [])],
      missing: missing.map(({ dueOn, excused, ...person }) => ({
        ...person,
        dueOn: dueOn && toIsoDay(dueOn),
        excused: excused && { ...excused, until: excused.until && toIsoDay(excused.until) },
        waitsForSheet: person.workId !== null && sheets.has(person.workId),
      })),
      missingNeeds: card ? listMissingNeeds(card, training) : [],
      part: {
        ...part,
        answerer: nameOf(training.answererId),
        otherAnswerer: nameOf(training.otherAnswererId),
        policy,
      },
      selfId: runs ? null : actor.personId,
      taught: card ? getWayTaught(card, facts) : "here",
      title: training.title,
      today,
      untaughtIds: card
        ? card.asks.filter(({ id }) => open.has(toLawPointKey(id))).map(({ id }) => id)
        : [],
    };
  },
  tool: false,
});
