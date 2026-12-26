import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type RequirementFacts, holdsFor } from "../../requirements/applies-to";
import { type LawCard, NEEDS } from "../../requirements/requirement-contract";
import { findLawCard } from "../../requirements/requirements";
import { defineTeamsRead } from "../access/define-teams-capability";
import { holdsNeed } from "../access/teams-actor";
import { notThere } from "../access/teams-answer";
import { getLawGiving, lawGivingSchema } from "../giving/_utils/law-giving";
import { listLooseFor, looseSchema } from "../proof/loose-records";
import { readCoverage } from "./_utils/coverage";
import { dutySchema, listDuties, listTickers } from "./_utils/duties";
import { isAsked } from "./_utils/is-asked";
import { toLawPointKey } from "./_utils/law-lessons";
import { listAsks } from "./_utils/list-asks";
import { readWhatsLeft } from "./_utils/read-whats-left";
import { takesClass } from "./_utils/takes-class";
import { getCompanyDay } from "./_utils/today";
import { getWayHere, isCityMissing } from "./_utils/way-taught";
import { WHATS_LEFT } from "./_utils/whats-left";
import { companyPartSchema, listMissingNeeds, readCompanyPart } from "./company-part";
import { listCardChanges } from "./law-changes";
import { getLawDates } from "./law-dates";
import { readPlacedCompany, toRequirementFacts } from "./law-facts";
import { type OurTraining, findOurTrainings } from "./our-trainings";
import { notForHereSchema, readNotForHere } from "./see-law";

const daySchema = z.iso.date();
const namedSchema = z.object({ id: uuidSchema(), name: z.string() });

const missingSchema = namedSchema.extend({
  dueOn: daySchema.nullable(),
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

function readOfLaw(
  card: LawCard | null,
  {
    facts,
    ours,
    today,
  }: { facts: RequirementFacts; ours: ReadonlyMap<string, OurTraining>; today: Date },
) {
  return card
    ? {
        askIds: listAsks(card, facts).map(({ id }) => id),
        changesOn: listCardChanges(card, { facts, today })[0]?.since ?? null,
        dates: getLawDates(card, facts),
        keepYears: getKeepYears(card, facts),
        taught: getWayHere(card, { facts, ours }),
      }
    : { askIds: [], changesOn: null, dates: null, keepYears: null, taught: "here" as const };
}

export const readRequired = defineTeamsRead({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "readRequired",
  needs: "leads",
  output: z.object({
    all: z.int().nonnegative(),
    askIds: z.array(z.string()),
    /** Whether anybody else there could be the second person to ask. */
    canPickOther: z.boolean(),
    cardId: z.string().nullable(),
    changesOn: daySchema.nullable(),
    dates: z
      .object({
        dueInDays: z.int().nullable(),
        everyMonths: z.int().nullable(),
        isCompanysChoice: z.boolean(),
      })
      .nullable(),
    done: z.int().nonnegative(),
    /** For whoever runs training. A team's lead has none of it. */
    duties: z.array(dutySchema),
    everyMonths: z.int().nullable(),
    id: uuidSchema(),
    isAsked: z.boolean(),
    isCityMissing: z.boolean(),
    isGiven: z.boolean(),
    isOwnCourse: z.boolean(),
    isReady: z.boolean(),
    keepYears: z.int().nullable(),
    languages: z.array(z.string()),
    lawGiving: lawGivingSchema,
    loose: z.array(looseSchema),
    missing: z.array(missingSchema),
    missingNeeds: z.array(z.enum(NEEDS)),
    notForHere: notForHereSchema,
    part: companyPartSchema
      .omit({ ticks: true })
      .extend({
        answerer: namedSchema.nullable(),
        otherAnswerer: namedSchema.nullable(),
        policy: z
          .object({ language: z.string(), title: z.string().nullable(), words: z.string() })
          .nullable(),
      }),
    selfId: uuidSchema().nullable(),
    takesClass: z.boolean(),
    taught: z.enum(["elsewhere", "here", "inPerson", "soon"]),
    title: z.string(),
    today: z.date(),
    untaughtIds: z.array(z.string()),
  }),
  reach: "people",
  run: async ({ actor, db, now }, { trainingId }) => {
    const [company, training, ours] = await Promise.all([
      readPlacedCompany(db),
      db.query.teamsTrainings.findFirst({
        where: { id: trainingId, state: { ne: "retired" } },
        with: {
          assignments: { columns: { everyMonths: true }, where: { stoppedAt: { isNull: true } } },
          editions: { columns: { id: true } },
          points: { columns: { key: true }, where: { state: "open" } },
          policy: true,
        },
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

    const [coverage, named, left, notForHere, there, loose] = await Promise.all([
      readCoverage(db, { today, trainingIds: [trainingId] }),
      db.names.findMany({ where: { id: { in: [...answererIds, ...listTickers(part)] } } }),
      readWhatsLeft(db, {
        now,
        organizationId: actor.organizationId,
        trainings: { id: trainingId },
      }),
      card && runs ? readNotForHere(db, { card, facts, ours }) : null,
      db.countThere(),
      card && runs ? listLooseFor(db, { card, title: training.title }) : [],
    ]);

    const { all, done, missing } = coverage(trainingId);

    const nameOf = (id: string | null) => named.find((person) => person.id === id) ?? null;
    const { assignments, editions, points, policy } = training;
    const open = new Set(points.map(({ key }) => key));

    return {
      ...readOfLaw(card, { facts, ours, today }),
      all,
      canPickOther: there > 1,
      cardId: training.cardId,
      done,
      duties: runs
        ? listDuties({ card, coverage: { all, done }, facts, names: named, part, today })
        : [],
      everyMonths: assignments.find(({ everyMonths }) => everyMonths)?.everyMonths ?? null,
      id: trainingId,
      isAsked: isAsked(company, training),
      isCityMissing: card !== null && runs && isCityMissing(card, facts),
      isGiven: assignments.length > 0,
      isOwnCourse: editions.length > 0,
      isReady: training.state === "ready",
      languages: [...((card && ours.get(card.id)?.languages) ?? [])],
      lawGiving: getLawGiving(training.cardId, facts),
      loose,
      missing: missing.map(({ dueOn, excused, ...person }) => ({
        ...person,
        dueOn: dueOn && toIsoDay(dueOn),
        excused: excused && { ...excused, until: excused.until && toIsoDay(excused.until) },
        left: (person.workId && left.get(person.workId)) || null,
      })),
      missingNeeds: card ? listMissingNeeds(card, training) : [],
      notForHere,
      part: {
        ...part,
        answerer: nameOf(training.answererId),
        otherAnswerer: nameOf(training.otherAnswererId),
        policy,
      },
      selfId: runs ? null : actor.personId,
      takesClass:
        training.state === "ready" && takesClass({ law: card && { card, facts, ours }, training }),
      title: training.title,
      today,
      untaughtIds: card
        ? card.asks.filter(({ id }) => open.has(toLawPointKey(id))).map(({ id }) => id)
        : [],
    };
  },
  tool: false,
});
