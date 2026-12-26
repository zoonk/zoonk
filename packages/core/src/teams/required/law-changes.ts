import { foundRow, tables } from "@zoonk/db";
import { addDays, addMonths, toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type LawCard, type LawCardChange } from "../../requirements/requirement-contract";
import { findLawCard } from "../../requirements/requirements";
import { listTextsHere } from "../../requirements/rules";
import { holdsFor } from "../../requirements/where";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { notThere, refuse } from "../access/teams-answer";
import { giveOut } from "../giving/give-out";
import { readCoverage } from "./_utils/coverage";
import { dutySchema, listDuties, listTickers } from "./_utils/duties";
import { getCompanyDay } from "./_utils/today";
import { readCompanyPart } from "./company-part";
import { type ReadLaw, findLaw } from "./law-reader";
import { findOurTrainings } from "./our-trainings";

const SHOWN_AFTER_MONTHS = 2;

export function listCardChanges(
  { card: { changes = [] }, reader }: ReadLaw,
  today: Date,
): LawCardChange[] {
  return changes
    .filter(
      (change) =>
        addMonths(new Date(change.since), SHOWN_AFTER_MONTHS) >= today &&
        holdsFor(change, reader) !== "no",
    )
    .toSorted((one, two) => one.since.localeCompare(two.since));
}

function findNews({ changes = [] }: LawCard): LawCardChange | null {
  return changes.findLast(({ inLessons }) => inLessons) ?? changes.at(-1) ?? null;
}

const changeSchema = z.object({
  duties: z.array(dutySchema),
  hearBy: z.iso.date().nullable(),
  since: z.iso.date(),
});

export const seeLawChange = defineTeamsRead({
  input: z.strictObject({ trainingId: uuidSchema() }),
  // copied-on-purpose: each reads only what its own page shows of a course.
  name: "seeLawChange",
  needs: "runs",
  output: z.object({
    cardId: z.string(),
    changes: z.array(changeSchema),
    hasNews: z.boolean(),
    people: z.int().nonnegative(),
    /** Of the card's texts, those of the law's own place. */
    textIds: z.array(z.string()),
    title: z.string(),
  }),
  reach: "people",
  run: async ({ db, now }, { trainingId }) => {
    const [company, training, ours] = await Promise.all([
      db.query.teamsCompanies.findFirst().then(foundRow),
      db.query.teamsTrainings.findFirst({
        where: { id: trainingId, state: { ne: "retired" } },
        with: { editions: { columns: { id: true } } },
      }),
      findOurTrainings(),
    ]);

    const law = findLaw(company, training);

    if (!training || !law) {
      return notThere();
    }

    const { card, reader } = law;
    const today = getCompanyDay(company, now);
    const coverage = await readCoverage(db, { today, trainingIds: [trainingId] });
    const notice = card.notice.find((clause) => holdsFor(clause, reader) === "yes");
    const part = readCompanyPart(training);

    const duties = listDuties({
      coverage: coverage(trainingId),
      law,
      names: await db.names.findMany({ where: { id: { in: listTickers(part) } } }),
      part,
      today,
    });

    const isNewOn = (id: string, since: string) =>
      card.asks.some((ask) => ask.id === id && ask.since === since);

    return {
      cardId: card.id,
      changes: listCardChanges({ card, reader }, today).map(({ inLessons, since }) => ({
        duties: duties.filter(({ id }) => isNewOn(id, since)),
        hearBy: notice && inLessons ? toIsoDay(addDays(new Date(since), -notice.days)) : null,
        since,
      })),
      // A course they changed is theirs, and what's new in ours isn't in it.
      hasNews:
        training.editions.length === 0 && (ours.get(card.id)?.version ?? 0) > training.version,
      people: coverage(trainingId).all,
      textIds: listTextsHere(card, reader),
      title: training.title,
    };
  },
  tool: false,
});

export const tellLawChange = defineTeamsChange({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "tellLawChange",
  needs: "runs",
  output: z.object({ isGoing: z.boolean() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { trainingId }) => {
    const { organizationId, personId, userId } = actor;

    const [company, training, ours] = await Promise.all([
      db.query.teamsCompanies.findFirst().then(foundRow),
      db.query.teamsTrainings.findFirst({ where: { id: trainingId, state: "ready" } }),
      findOurTrainings(tx),
    ]);

    const card = training?.cardId ? findLawCard(training.cardId) : null;

    if (!training || !card) {
      return notThere();
    }

    const news = findNews(card);
    const version = ours.get(card.id)?.version ?? 0;

    // Asked twice at once, one of them moves the version and the other finds it moved.
    const moved = await db
      .update(tables.teamsTrainings)
      .set({ version })
      .where(
        matching.teamsTrainings({ editions: false, id: trainingId, version: { lt: version } }),
      );

    if (!news || (moved.rowCount ?? 0) === 0) {
      return refuse("nothingNew");
    }

    const day = new Date(news.since);
    const [language] = company.languages;
    const words = Object.entries(news.words).find(([locale]) => locale === language)?.[1];

    const assignment = foundRow(
      await db
        .insert(tables.teamsAssignments)
        .values({
          dueOn: day >= getCompanyDay(company, now) ? day : null,
          forEveryone: true,
          givenById: personId,
          kind: "news",
          newsVersion: version,
          trainingId,
          whoeverJoins: false,
          words: words ?? news.words.en,
        })
        .returning(),
    );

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
