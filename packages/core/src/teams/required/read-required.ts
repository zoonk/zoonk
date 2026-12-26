import { foundRow } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { CLASS_FIELDS, listClassFields } from "../../requirements/certificate-fields";
import { ACTIVITIES, NEEDS, isActivity } from "../../requirements/requirement-contract";
import { defineTeamsRead } from "../access/define-teams-capability";
import { holdsNeed } from "../access/teams-actor";
import { notThere } from "../access/teams-answer";
import { getLawGiving, lawGivingSchema } from "../giving/_utils/law-giving";
import { findWordsGaps, wordsGapSchema } from "../languages/words-gap";
import { listLooseFor, looseSchema } from "../proof/loose-records";
import { findTaughtInPerson } from "../work/find-taught-in-person";
import { readCoverage } from "./_utils/coverage";
import { dutySchema, listDuties, listTickers } from "./_utils/duties";
import { toLawPointKey } from "./_utils/law-lessons";
import { readLaw } from "./_utils/read-law";
import { readWhatsLeft } from "./_utils/read-whats-left";
import { rulesSchema } from "./_utils/rules-schema";
import { readSaidGroups, saidGroupsSchema } from "./_utils/said-groups";
import { isOnScreen, takesClass } from "./_utils/takes-class";
import { getCompanyDay } from "./_utils/today";
import { wayHereSchema } from "./_utils/way-taught";
import { WHATS_LEFT } from "./_utils/whats-left";
import { companyPartSchema, listMissingNeeds, readCompanyPart } from "./company-part";
import { listCardChanges } from "./law-changes";
import { type ReadLaw, findLaw, toPlace } from "./law-reader";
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

const NO_LAW = {
  askIds: [],
  cardId: null,
  changesOn: null,
  classFields: [],
  languages: [],
  lawGiving: null,
  missingNeeds: [],
  rules: null,
  taught: "here" as const,
  untaughtIds: [],
};

function readOfLaw(
  law: ReadLaw | null,
  {
    open,
    ours,
    today,
    training,
  }: {
    /** What the company's own copy no longer teaches. */
    open: ReadonlySet<string | null>;
    ours: ReadonlyMap<string, OurTraining>;
    today: Date;
    training: Parameters<typeof listMissingNeeds>[1] & { editions: readonly unknown[] };
  },
) {
  if (!law) {
    return NO_LAW;
  }

  const { card, reader } = law;

  return {
    ...readLaw(card, { ours, reader }),
    changesOn: listCardChanges(law, today)[0]?.since ?? null,
    classFields: listClassFields(law, {
      isOnScreen: isOnScreen({ law: { ...law, ours }, training }),
    }),
    languages: [...(ours.get(card.id)?.languages ?? [])],
    lawGiving: getLawGiving(card, reader),
    missingNeeds: listMissingNeeds(card, training),
    untaughtIds: card.asks.filter(({ id }) => open.has(toLawPointKey(id))).map(({ id }) => id),
  };
}

const partSchema = companyPartSchema.omit({ inOthers: true, ticks: true }).extend({
  answerer: namedSchema.nullable(),
  otherAnswerer: namedSchema.nullable(),
  policy: z
    .object({ language: z.string(), title: z.string().nullable(), words: z.string() })
    .nullable(),
  /** Where the company said it works, which the empty field about it starts from. */
  worksAt: z.object({
    city: z.string().nullable(),
    country: z.string(),
    region: z.string().nullable(),
    work: z.array(z.enum(ACTIVITIES)),
  }),
});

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
    /** What its law wants on the certificate that only whoever records a class can say. */
    classFields: z.array(z.enum(CLASS_FIELDS)),
    done: z.int().nonnegative(),
    /** For whoever runs training. A team's lead has none of it. */
    duties: z.array(dutySchema),
    everyMonths: z.int().nullable(),
    id: uuidSchema(),
    isGiven: z.boolean(),
    isInPerson: z.boolean(),
    isOwnCourse: z.boolean(),
    isReady: z.boolean(),
    languages: z.array(z.string()),
    lawGiving: lawGivingSchema,
    lawSchedule: z.string().nullable(),
    loose: z.array(looseSchema),
    missing: z.array(missingSchema),
    missingNeeds: z.array(z.enum(NEEDS)),
    notForHere: notForHereSchema,
    part: partSchema,
    /** How many people have a record of it. */
    recorded: z.int().nonnegative(),
    rules: rulesSchema.nullable(),
    saidGroups: saidGroupsSchema,
    selfId: uuidSchema().nullable(),
    takesClass: z.boolean(),
    taught: wayHereSchema,
    title: z.string(),
    today: z.date(),
    untaughtIds: z.array(z.string()),
    /** Whoever still takes it and reads a language that what the company wrote about it isn't in. */
    words: wordsGapSchema.nullable(),
  }),
  reach: "people",
  run: async ({ actor, db, now }, { trainingId }) => {
    const [company, training, ours] = await Promise.all([
      db.query.teamsCompanies.findFirst().then(foundRow),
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

    const law = findLaw(company, training);
    const today = getCompanyDay(company, now);
    const part = readCompanyPart(training);
    const runs = holdsNeed(actor, "runs");
    const answererIds = [training.answererId, training.otherAnswererId].filter((id) => id !== null);

    const main = company.languages[0] ?? DEFAULT_LOCALE;

    const [coverage, named, left, notForHere, there, loose, saidGroups, words, inPerson] =
      await Promise.all([
        readCoverage(db, { today, trainingIds: [trainingId] }),
        db.names.findMany({ where: { id: { in: [...answererIds, ...listTickers(part)] } } }),
        readWhatsLeft(db, {
          now,
          organizationId: actor.organizationId,
          trainings: { id: trainingId },
        }),
        law && runs && !training.lawPlace
          ? readNotForHere(db, { card: law.card, place: toPlace(company) })
          : null,
        db.countThere(),
        law && runs
          ? listLooseFor(db, { card: law.card, place: law.reader.place, title: training.title })
          : [],
        readSaidGroups(db, { laws: [law], where: { leftOn: { isNull: true } } }),
        runs ? findWordsGaps(db, { main, now, trainingIds: [trainingId] }) : null,
        findTaughtInPerson(db, { trainingIds: [trainingId] }),
      ]);

    const { all, done, isAsked, missing, recorded } = coverage(trainingId);

    const nameOf = (id: string | null) => named.find((person) => person.id === id) ?? null;
    const { assignments, editions, points, policy } = training;
    const { city, country, region } = company;
    const work = company.work.filter((one) => isActivity(one));
    const open = new Set(points.map(({ key }) => key));

    return {
      ...readOfLaw(law, { open, ours, today, training }),
      all,
      canPickOther: there > 1,
      done,
      duties: runs ? listDuties({ coverage: { all, done }, law, names: named, part, today }) : [],
      everyMonths: assignments.find(({ everyMonths }) => everyMonths)?.everyMonths ?? null,
      id: trainingId,
      isGiven: isAsked,
      isInPerson: inPerson.has(trainingId),
      isOwnCourse: editions.length > 0,
      isReady: training.state === "ready",
      lawSchedule: training.lawSchedule,
      loose,
      missing: missing.map(({ dueOn, excused, ...person }) => ({
        ...person,
        dueOn: dueOn && toIsoDay(dueOn),
        excused: excused && { ...excused, until: excused.until && toIsoDay(excused.until) },
        left: (person.workId && left.get(person.workId)) || null,
      })),
      notForHere,
      part: {
        ...part,
        answerer: nameOf(training.answererId),
        otherAnswerer: nameOf(training.otherAnswererId),
        policy,
        worksAt: { city, country, region, work },
      },
      recorded,
      saidGroups,
      selfId: runs ? null : actor.personId,
      takesClass:
        training.state === "ready" && takesClass({ law: law && { ...law, ours }, training }),
      title: training.title,
      today,
      words: words?.get(trainingId) ?? null,
    };
  },
  tool: false,
});
