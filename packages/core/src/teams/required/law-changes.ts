import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type RequirementFacts, holdsFor, pickClause } from "../../requirements/applies-to";
import { type LawCard, type LawCardChange } from "../../requirements/requirement-contract";
import { findLawCard } from "../../requirements/requirements";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { giveOut } from "../giving/give-out";
import { addDays, addMonths } from "../work/_utils/days";
import { readCoverage } from "./_utils/coverage";
import { dutySchema, listDuties, listTickers } from "./_utils/duties";
import { getCompanyDay, toIsoDay } from "./_utils/today";
import { readCompanyPart } from "./company-part";
import { readPlacedCompany, toRequirementFacts } from "./law-facts";
import { findOurTrainings } from "./our-trainings";

/** A change stays on the page this long after its day. */
const SHOWN_AFTER_MONTHS = 2;

/** What changed in a law for a company like this one, or is about to: the soonest first. */
export function listCardChanges(
  { changes = [] }: LawCard,
  { facts, today }: { facts: RequirementFacts; today: Date },
): LawCardChange[] {
  return changes
    .filter(
      (change) =>
        addMonths(new Date(change.since), SHOWN_AFTER_MONTHS) >= today &&
        (!change.for || holdsFor(change.for, facts)),
    )
    .toSorted((one, two) => one.since.localeCompare(two.since));
}

/** The change of the law our course's newest lessons came with. */
function findNews({ changes = [] }: LawCard): LawCardChange | null {
  return changes.findLast(({ inLessons }) => inLessons) ?? changes.at(-1) ?? null;
}

const changeSchema = z.object({
  /** What the company has to do from that day, and what of it is done. */
  duties: z.array(dutySchema),
  /** The last day to tell people that their training changes, when the law wants them to hear before. */
  hearBy: z.iso.date().nullable(),
  since: z.iso.date(),
});

/** What changes in a law, from when and for how many people. The words are the card's. */
export const seeLawChange = defineTeamsRead({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "seeLawChange",
  needs: "runs",
  output: z.object({
    cardId: z.string(),
    changes: z.array(changeSchema),
    /** Our course has it, and people who took the one before haven't been told. */
    hasNews: z.boolean(),
    people: z.int().nonnegative(),
    title: z.string(),
  }),
  reach: "people",
  run: async ({ db, now }, { trainingId }) => {
    const [company, training, ours] = await Promise.all([
      readPlacedCompany(db),
      db.teamsTraining.findFirst({
        include: { editions: { select: { id: true } } },
        where: { id: trainingId, state: { not: "retired" } },
      }),
      findOurTrainings(),
    ]);

    const card = training?.cardId ? findLawCard(training.cardId) : null;

    if (!training || !card) {
      return notThere();
    }

    const facts = toRequirementFacts(company);
    const today = getCompanyDay(company, now);
    const coverage = await readCoverage(db, { today, trainingIds: [trainingId] });
    const notice = pickClause(card.notice, facts);
    const part = readCompanyPart(training);

    const duties = listDuties({
      card,
      coverage: coverage(trainingId),
      facts,
      hasPolicy: training.policyHash !== null,
      names: await db.names.findMany({ where: { id: { in: listTickers(part) } } }),
      part,
    });

    const isNewOn = (id: string, since: string) =>
      card.asks.some((ask) => ask.id === id && ask.since === since);

    return {
      cardId: card.id,
      changes: listCardChanges(card, { facts, today }).map(({ inLessons, since }) => ({
        duties: duties.filter(({ id }) => isNewOn(id, since)),
        hearBy: notice && inLessons ? toIsoDay(addDays(new Date(since), -notice.days)) : null,
        since,
      })),
      // A course they changed is theirs, and what's new in ours isn't in it.
      hasNews:
        training.editions.length === 0 && (ours.get(card.id)?.version ?? 0) > training.version,
      people: coverage(trainingId).all,
      title: training.title,
    };
  },
  tool: false,
});

/** Tells whoever took the course before a law changed what's new in it, by the day it starts. */
export const tellLawChange = defineTeamsChange({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "tellLawChange",
  needs: "runs",
  output: z.object({ isGoing: z.boolean() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { trainingId }) => {
    const { organizationId, personId, userId } = actor;

    const [company, training, ours] = await Promise.all([
      db.teamsCompany.findFirstOrThrow(),
      db.teamsTraining.findFirst({ where: { id: trainingId, state: "ready" } }),
      findOurTrainings(tx),
    ]);

    const card = training?.cardId ? findLawCard(training.cardId) : null;

    if (!training || !card) {
      return notThere();
    }

    const news = findNews(card);
    const version = ours.get(card.id)?.version ?? 0;

    // Asked twice at once, one of them moves the version and the other finds it moved.
    const moved = await db.teamsTraining.updateMany({
      data: { version },
      where: { editions: { none: {} }, id: trainingId, version: { lt: version } },
    });

    if (!news || moved.count === 0) {
      return refuse("nothingNew");
    }

    const day = new Date(news.since);
    const [language] = company.languages;
    const words = Object.entries(news.words).find(([locale]) => locale === language)?.[1];

    const assignment = await db.teamsAssignment.create({
      data: {
        dueOn: day >= getCompanyDay(company, now) ? day : null,
        forEveryone: true,
        givenById: personId,
        kind: "news",
        newsVersion: version,
        trainingId,
        whoeverJoins: false,
        words: words ?? news.words.en,
      },
    });

    const { isGoing } = await giveOut(tx, {
      assignmentId: assignment.id,
      now,
      organizationId,
      userId,
    });

    return {
      aboutId: trainingId,
      after: { version },
      before: { version: training.version },
      output: { isGoing },
    };
  },
  tool: false,
});
